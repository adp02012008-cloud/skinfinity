import mongoose from 'mongoose';
import { config as loadEnv } from 'dotenv';
import { ALL_SCHEMA_DEFINITIONS } from '../schema-registry';
import { redactMongoUri } from '../database.config';
import {
  SEED_BRANDS,
  SEED_CATEGORIES,
  SEED_PERMISSIONS,
  SEED_ROLES,
  SEED_SETTINGS,
} from '../seeds/seed-data';

loadEnv({ path: '.env' });

async function runSeed(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run development seed script in production!');
  }

  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DATABASE || 'skinfinity_dev';

  if (!uri) {
    console.error('MONGODB_URI is not set in apps/api/.env. Configure Atlas credentials before running db:seed.');
    process.exitCode = 1;
    return;
  }

  console.log(`Connecting to ${dbName} (${redactMongoUri(uri)})...`);
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 5000 });

  try {
    const models = new Map<string, mongoose.Model<Record<string, unknown>>>();
    for (const def of ALL_SCHEMA_DEFINITIONS) {
      const m = mongoose.model<Record<string, unknown>>(def.name, def.schema, def.collection);
      models.set(def.name, m);
    }

    const Permission = models.get('Permission')!;
    const Role = models.get('Role')!;
    const Category = models.get('Category')!;
    const Brand = models.get('Brand')!;
    const Setting = models.get('Setting')!;

    for (const permission of SEED_PERMISSIONS) {
      await Permission.updateOne({ code: permission.code }, { $setOnInsert: permission }, { upsert: true });
    }
    for (const role of SEED_ROLES) {
      await Role.updateOne({ code: role.code }, { $setOnInsert: { ...role, isSystemRole: true } }, { upsert: true });
    }
    for (const category of SEED_CATEGORIES) {
      await Category.updateOne({ slug: category.slug }, { $setOnInsert: { ...category, parentCategoryId: null, isActive: true } }, { upsert: true });
    }
    for (const brand of SEED_BRANDS) {
      await Brand.updateOne({ slug: brand.slug }, { $setOnInsert: { ...brand, isActive: true } }, { upsert: true });
    }
    for (const setting of SEED_SETTINGS) {
      await Setting.updateOne({ key: setting.key }, { $setOnInsert: setting }, { upsert: true });
    }

    console.log('Development seed completed idempotently.');
  } finally {
    await mongoose.disconnect();
  }
}

void runSeed();
