import mongoose from 'mongoose';
import { config as loadEnv } from 'dotenv';
import { FileAssetSchema } from '../../modules/storage/schemas/file-asset.schema';
import { COLLECTIONS, GRIDFS_BUCKET_NAME } from '../database.constants';

loadEnv({ path: '.env' });

async function runCleanup(): Promise<void> {
  const dryRun = !process.argv.includes('--execute');
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DATABASE || 'skinfinity_dev';
  if (!uri) {
    console.error('MONGODB_URI is not set in apps/api/.env.');
    process.exitCode = 1;
    return;
  }

  console.log(`GridFS cleanup mode: ${dryRun ? 'DRY-RUN (no deletions)' : 'EXECUTE'}`);
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 5000 });

  try {
    const db = mongoose.connection.db!;
    const FileAsset = mongoose.model('FileAsset', FileAssetSchema, COLLECTIONS.FILE_ASSETS);
    const staleCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const staleUploading = await FileAsset.find({
      status: { $in: ['UPLOADING', 'FAILED'] },
      createdAt: { $lt: staleCutoff },
    }).select('_id gridfsFileId status');

    const gridfsCount = await db.collection(`${GRIDFS_BUCKET_NAME}.files`).countDocuments();
    console.log(`Total GridFS files: ${gridfsCount}`);
    console.log(`Stale UPLOADING/FAILED metadata candidates: ${staleUploading.length}`);

    if (!dryRun) {
      console.log('Manual execution confirmed — run per-asset reference checks before deleting in production.');
    }
  } finally {
    await mongoose.disconnect();
  }
}

void runCleanup();
