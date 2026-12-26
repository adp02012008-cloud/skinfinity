import mongoose from 'mongoose';
import { config as loadEnv } from 'dotenv';
import { redactMongoUri } from '../database.config';

loadEnv({ path: '.env' });

async function checkDatabase(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DATABASE || 'skinfinity_dev';

  if (!uri) {
    console.error('MONGODB_URI is not set in apps/api/.env.');
    process.exitCode = 1;
    return;
  }

  console.log(`Checking MongoDB connection to ${dbName} (${redactMongoUri(uri)})...`);
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 5000 });

  try {
    const db = mongoose.connection.db;
    if (!db) {
      throw new Error('Database handle unavailable');
    }
    await db.admin().ping();
    const collections = await db.listCollections().toArray();
    console.log(`Connected! Existing collections: ${collections.length}`);
  } finally {
    await mongoose.disconnect();
  }
}

void checkDatabase();
