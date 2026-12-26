import { BadRequestException, Injectable, PayloadTooLargeException } from '@nestjs/common';
import { ERROR_CODES } from '../../../common/constants/error-codes';
import {
  CATEGORY_MAX_BYTES,
  IMAGE_CATEGORIES,
  type FileCategory,
} from '../storage.constants';

export type DetectedFormat = {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
  extension: 'jpg' | 'png' | 'webp' | 'pdf';
  isImage: boolean;
};

@Injectable()
export class FileValidationService {
  sanitizeFilename(rawName: string): string {
    const base = rawName
      .replace(/\\/g, '/')
      .split('/')
      .pop() ?? 'file';

    const cleaned = base
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '')
      .replace(/\s+/g, '_')
      .replace(/\.{2,}/g, '.')
      .trim();

    return (cleaned || 'file').slice(0, 120);
  }

  detectFileSignature(buffer: Buffer): DetectedFormat | null {
    if (!buffer || buffer.length < 12) {
      return null;
    }

    // JPEG: FF D8 FF
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return { mimeType: 'image/jpeg', extension: 'jpg', isImage: true };
    }

    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    ) {
      return { mimeType: 'image/png', extension: 'png', isImage: true };
    }

    // WebP: RIFF....WEBP
    if (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return { mimeType: 'image/webp', extension: 'webp', isImage: true };
    }

    // PDF: %PDF-
    if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
      return { mimeType: 'application/pdf', extension: 'pdf', isImage: false };
    }

    return null;
  }

  validateUpload(buffer: Buffer, category: FileCategory, originalFilename: string): {
    detected: DetectedFormat;
    sanitizedFilename: string;
  } {
    if (!buffer || buffer.length === 0) {
      throw new BadRequestException({
        code: ERROR_CODES.FILE_CONTENT_INVALID,
        message: 'Uploaded file is empty.',
      });
    }

    const maxBytes = CATEGORY_MAX_BYTES[category];
    if (!maxBytes) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Unsupported file category.',
      });
    }

    if (buffer.length > maxBytes) {
      throw new PayloadTooLargeException({
        code: ERROR_CODES.FILE_TOO_LARGE,
        message: `File exceeds the maximum allowed size of ${Math.round(maxBytes / (1024 * 1024))} MB for ${category}.`,
      });
    }

    const detected = this.detectFileSignature(buffer);
    if (!detected) {
      throw new BadRequestException({
        code: ERROR_CODES.FILE_TYPE_NOT_ALLOWED,
        message: 'File content does not match a permitted format (JPEG, PNG, WebP, or PDF).',
      });
    }

    const imageOnlyCategory = IMAGE_CATEGORIES.includes(category);
    if (imageOnlyCategory && !detected.isImage) {
      throw new BadRequestException({
        code: ERROR_CODES.FILE_TYPE_NOT_ALLOWED,
        message: `Only JPEG, PNG, or WebP images are allowed for ${category}.`,
      });
    }

    if (!imageOnlyCategory && detected.mimeType === 'image/webp') {
      throw new BadRequestException({
        code: ERROR_CODES.FILE_TYPE_NOT_ALLOWED,
        message: `Documents must be PDF, JPEG, or PNG for ${category}.`,
      });
    }

    return {
      detected,
      sanitizedFilename: this.sanitizeFilename(originalFilename),
    };
  }
}
