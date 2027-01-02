import { BadRequestException, ConflictException, PayloadTooLargeException } from '@nestjs/common';
import { Types } from 'mongoose';
import sharp from 'sharp';
import { FileValidationService } from './services/file-validation.service';
import { ImageProcessingService } from './services/image-processing.service';
import { StorageService } from './services/storage.service';

describe('Phase 6 file validation & Sharp image processing', () => {
  const validator = new FileValidationService();
  const processor = new ImageProcessingService();

  it('sanitizes filenames against directory traversal and control characters', () => {
    expect(validator.sanitizeFilename('../../etc/passwd')).toBe('passwd');
    expect(validator.sanitizeFilename('bad\u0000name..png')).toBe('badname.png');
    expect(validator.sanitizeFilename('my product photo.png')).toBe('my_product_photo.png');
  });

  it('detects real file signatures and rejects spoofed/executable files', () => {
    const fakeExe = Buffer.from('MZ\x90\x00\x03\x00\x00\x00\x04\x00\x00\x00fake-exe');
    expect(() => validator.validateUpload(fakeExe, 'PRODUCT_IMAGE', 'photo.jpg')).toThrow(BadRequestException);

    const fakeHtml = Buffer.from('<html><script>alert(1)</script></html>');
    expect(() => validator.validateUpload(fakeHtml, 'SELLER_KYC_DOCUMENT', 'doc.pdf')).toThrow(BadRequestException);

    expect(() => validator.validateUpload(Buffer.alloc(0), 'PRODUCT_IMAGE', 'empty.jpg')).toThrow(BadRequestException);

    const oversized = Buffer.alloc(3 * 1024 * 1024);
    oversized[0] = 0xff;
    oversized[1] = 0xd8;
    oversized[2] = 0xff;
    expect(() => validator.validateUpload(oversized, 'PRODUCT_IMAGE', 'big.jpg')).toThrow(PayloadTooLargeException);

    const pdfHeader = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj');
    const pdfCheck = validator.validateUpload(pdfHeader, 'SELLER_KYC_DOCUMENT', 'kyc.pdf');
    expect(pdfCheck.detected.mimeType).toBe('application/pdf');
    // PDFs must be rejected on image-only categories
    expect(() => validator.validateUpload(pdfHeader, 'PRODUCT_IMAGE', 'kyc.pdf')).toThrow(BadRequestException);
  });

  it('resizes, strips metadata, and compresses a real PNG into WebP via Sharp', async () => {
    const inputPng = await sharp({
      create: {
        width: 1600,
        height: 1200,
        channels: 4,
        background: { r: 79, g: 70, b: 229, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const valid = validator.validateUpload(inputPng, 'PRODUCT_IMAGE', 'serum.png');
    expect(valid.detected.mimeType).toBe('image/png');

    const processed = await processor.processImage(inputPng, 'PRODUCT_IMAGE');
    expect(processed.mimeType).toBe('image/webp');
    expect(processed.extension).toBe('webp');
    expect(processed.width).toBe(1200);
    expect(processed.height).toBe(900); // Aspect ratio preserved (4:3)
    expect(processed.buffer.length).toBeGreaterThan(0);
    expect(processed.buffer.length).toBeLessThan(inputPng.length);
    expect(processed.checksum).toHaveLength(64);
  });

  it('rejects corrupted image buffers safely', async () => {
    const corruptPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 1, 2, 3, 4]);
    await expect(processor.processImage(corruptPng, 'PRODUCT_IMAGE')).rejects.toThrow(BadRequestException);
  });

  it('blocks deleting a GridFS file still referenced by a product (Phase 19.6)', async () => {
    const fileId = new Types.ObjectId();
    const ownerId = new Types.ObjectId();
    const fileAssetModel = {
      findById: jest.fn().mockResolvedValue({
        _id: fileId,
        ownerUserId: ownerId,
        status: 'READY',
        category: 'PRODUCT_IMAGE',
        accessLevel: 'PUBLIC',
        gridfsFileId: new Types.ObjectId(),
      }),
      updateOne: jest.fn(),
    };
    const productModel = {
      exists: jest.fn().mockResolvedValue({ _id: new Types.ObjectId() }),
    };
    const gridFsProvider = { deleteFile: jest.fn() };

    const service = new StorageService(
      { get: jest.fn() } as never,
      gridFsProvider as never,
      validator,
      processor,
      fileAssetModel as never,
      productModel as never,
      undefined,
    );

    await expect(
      service.deleteFile(fileId, { userId: ownerId.toString(), roles: ['SELLER'], permissions: [], sessionId: 's1', portal: 'SELLER' }),
    ).rejects.toThrow(ConflictException);
    expect(gridFsProvider.deleteFile).not.toHaveBeenCalled();
    expect(fileAssetModel.updateOne).not.toHaveBeenCalled();
  });

  it('supports safe dry-run and delete cleanup of unreferenced uploads only (Phase 19.6)', async () => {
    const referencedId = new Types.ObjectId();
    const orphanId = new Types.ObjectId();
    const orphanGridFsId = new Types.ObjectId();
    const fileAssetModel = {
      countDocuments: jest.fn().mockResolvedValue(0),
      find: jest.fn().mockReturnValue({
        select: () => ({
          sort: () => ({
            limit: async () => [
              { _id: referencedId, gridfsFileId: new Types.ObjectId(), status: 'READY', storedSize: 100 },
              { _id: orphanId, gridfsFileId: orphanGridFsId, status: 'READY', storedSize: 200 },
            ],
          }),
        }),
      }),
      findOneAndUpdate: jest.fn().mockResolvedValue({ _id: orphanId, status: 'DELETION_PENDING' }),
      updateOne: jest.fn().mockResolvedValue({}),
    };
    const productModel = {
      exists: jest.fn().mockImplementation(({ imageAssetIds }: { imageAssetIds: Types.ObjectId }) =>
        imageAssetIds.toString() === referencedId.toString() ? { _id: new Types.ObjectId() } : null,
      ),
    };
    const gridFsProvider = { deleteFile: jest.fn().mockResolvedValue(undefined) };

    const service = new StorageService(
      { get: jest.fn() } as never,
      gridFsProvider as never,
      validator,
      processor,
      fileAssetModel as never,
      productModel as never,
      undefined,
    );

    const dryRun = await service.cleanupUnreferencedUploads({ olderThanHours: 24, dryRun: true });
    expect(dryRun.dryRun).toBe(true);
    expect(dryRun.scanned).toBe(2);
    expect(dryRun.skippedReferenced).toBe(1);
    expect(dryRun.candidates).toEqual([orphanId.toString()]);
    expect(dryRun.deletedCount).toBe(0);
    expect(gridFsProvider.deleteFile).not.toHaveBeenCalled();

    const execute = await service.cleanupUnreferencedUploads({ olderThanHours: 24, dryRun: false });
    expect(execute.dryRun).toBe(false);
    expect(execute.skippedReferenced).toBe(1);
    expect(execute.deletedCount).toBe(1);
    expect(gridFsProvider.deleteFile).toHaveBeenCalledWith(orphanGridFsId.toString());
  });
});
