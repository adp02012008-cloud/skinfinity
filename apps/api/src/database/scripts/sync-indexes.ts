import mongoose from 'mongoose';
import { config as loadEnv } from 'dotenv';
import { ALL_SCHEMA_DEFINITIONS } from '../schema-registry';
import { redactMongoUri } from '../database.config';

loadEnv({ path: '.env' });

async function syncIndexes(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DATABASE || 'skinfinity_dev';

  if (!uri) {
    console.error('MONGODB_URI is not set in apps/api/.env. Configure Atlas credentials before running db:indexes.');
    process.exitCode = 1;
    return;
  }

  console.log(`Syncing indexes for ${ALL_SCHEMA_DEFINITIONS.length} collections in ${dbName} (${redactMongoUri(uri)})...`);
  await mongoose.connect(uri, { dbName, autoIndex: false, serverSelectionTimeoutMS: 5000 });

  try {
    for (const def of ALL_SCHEMA_DEFINITIONS) {
      const model = mongoose.model(def.name, def.schema, def.collection);
      await model.syncIndexes();
      console.log(`  ✓ ${def.collection}`);
    }
    console.log('All indexes synchronized safely.');
  } finally {
    await mongoose.disconnect();
  }
}

void syncIndexes();
