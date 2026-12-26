import { Injectable, Optional, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { mongo, type Connection } from 'mongoose';
import { Readable } from 'node:stream';
import { ERROR_CODES } from '../../../common/constants/error-codes';
import { GRIDFS_BUCKET_NAME } from '../../../database/database.constants';
import type { StorageProvider } from '../storage-provider.interface';

const { GridFSBucket, ObjectId } = mongo;

@Injectable()
export class GridFsProvider implements StorageProvider {
  readonly providerName = 'GRIDFS' as const;

  constructor(@Optional() @InjectConnection() private readonly connection?: Connection) {}

  private getDb() {
    if (!this.connection || this.connection.readyState !== 1 || !this.connection.db) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.STORAGE_UNAVAILABLE,
        message: 'MongoDB GridFS storage is not connected.',
      });
    }
    return this.connection.db;
  }

  private getBucket() {
    return new GridFSBucket(this.getDb(), { bucketName: GRIDFS_BUCKET_NAME });
  }

  async uploadBuffer(params: {
    buffer: Buffer;
    filename: string;
    contentType: string;
    metadata?: Record<string, unknown>;
  }): Promise<string> {
    const bucket = this.getBucket();
    return new Promise<string>((resolve, reject) => {
      const uploadStream = bucket.openUploadStream(params.filename, {
        metadata: {
          ...params.metadata,
          contentType: params.contentType,
        },
      });

      const readable = Readable.from(params.buffer);
      uploadStream.on('error', reject);
      readable.on('error', (err) => {
        uploadStream.abort().catch(() => undefined);
        reject(err);
      });
      uploadStream.on('finish', () => {
        resolve(uploadStream.id.toString());
      });

      readable.pipe(uploadStream);
    });
  }

  openDownloadStream(storageFileId: string): Readable {
    const bucket = this.getBucket();
    return bucket.openDownloadStream(new ObjectId(storageFileId));
  }

  async fileExists(storageFileId: string): Promise<boolean> {
    const db = this.getDb();
    const doc = await db
      .collection(`${GRIDFS_BUCKET_NAME}.files`)
      .findOne({ _id: new ObjectId(storageFileId) }, { projection: { _id: 1 } });
    return Boolean(doc);
  }

  async deleteFile(storageFileId: string): Promise<void> {
    const bucket = this.getBucket();
    await bucket.delete(new ObjectId(storageFileId));
  }

  async getUsageStats(): Promise<{ fileCount: number; totalBytes: number }> {
    const db = this.getDb();
    const result = await db
      .collection(`${GRIDFS_BUCKET_NAME}.files`)
      .aggregate<{ fileCount: number; totalBytes: number }>([
        {
          $group: {
            _id: null,
            fileCount: { $sum: 1 },
            totalBytes: { $sum: '$length' },
          },
        },
      ])
      .toArray();
    return result[0] ?? { fileCount: 0, totalBytes: 0 };
  }
}
