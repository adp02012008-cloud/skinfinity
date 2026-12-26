import { BadRequestException, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { ERROR_CODES } from '../../../common/constants/error-codes';
import { IMAGE_PRESETS, MAX_IMAGE_PIXELS, type FileCategory } from '../storage.constants';

export interface ProcessedImageResult {
  buffer: Buffer;
  mimeType: 'image/webp';
  extension: 'webp';
  width: number;
  height: number;
  checksum: string;
}

@Injectable()
export class ImageProcessingService {
  computeChecksum(buffer: Buffer): string {
    return createHash('sha256').update(buffer).digest('hex');
  }

  async processImage(inputBuffer: Buffer, category: FileCategory): Promise<ProcessedImageResult> {
    const preset = IMAGE_PRESETS[category] ?? {
      maxWidth: 1200,
      maxHeight: 1200,
      quality: 75,
      maxInputBytes: 2 * 1024 * 1024,
    };

    try {
      const metadata = await sharp(inputBuffer, {
        limitInputPixels: MAX_IMAGE_PIXELS,
        failOn: 'error',
      }).metadata();

      if (!metadata.width || !metadata.height) {
        throw new Error('Missing image dimensions');
      }

      if (metadata.width * metadata.height > MAX_IMAGE_PIXELS) {
        throw new BadRequestException({
          code: ERROR_CODES.FILE_PROCESSING_FAILED,
          message: 'Image dimensions exceed the maximum permitted pixel limit.',
        });
      }

      // Auto-rotate by EXIF, resize without enlarging, strip metadata, encode WebP
      const { data, info } = await sharp(inputBuffer, {
        limitInputPixels: MAX_IMAGE_PIXELS,
        failOn: 'error',
      })
        .rotate()
        .resize({
          width: preset.maxWidth,
          height: preset.maxHeight,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: preset.quality })
        .toBuffer({ resolveWithObject: true });

      return {
        buffer: data,
        mimeType: 'image/webp',
        extension: 'webp',
        width: info.width,
        height: info.height,
        checksum: this.computeChecksum(data),
      };
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new BadRequestException({
        code: ERROR_CODES.FILE_PROCESSING_FAILED,
        message: 'Uploaded image could not be decoded or processed safely.',
      });
    }
  }
}
