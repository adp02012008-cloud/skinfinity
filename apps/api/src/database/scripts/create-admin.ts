import * as readline from 'node:readline/promises';
import { randomBytes } from 'node:crypto';
import { stdin as input, stdout as output } from 'node:process';
import { argon2id } from 'hash-wasm';
import mongoose from 'mongoose';
import { config as loadEnv } from 'dotenv';
import { UserSchema } from '../../modules/users/schemas/user.schema';
import { AuditLogSchema } from '../../modules/audit/schemas/audit-log.schema';
import { COLLECTIONS } from '../database.constants';

loadEnv({ path: '.env' });

async function createSuperAdmin(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DATABASE || 'skinfinity_dev';
  if (!uri) {
    console.error('MONGODB_URI is not set in apps/api/.env.');
    process.exitCode = 1;
    return;
  }

  const rl = readline.createInterface({ input, output });
  try {
    const fullName = (await rl.question('Super Admin full name: ')).trim();
    const email = (await rl.question('Super Admin email: ')).trim().toLowerCase();
    const password = await rl.question('Super Admin password (min 15 chars, not logged): ');

    if (fullName.length < 2 || !email.includes('@') || password.length < 15 || password.length > 128) {
      console.error('Invalid input. Provide a valid name, email, and 15-128 character passphrase.');
      process.exitCode = 1;
      return;
    }

    await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 5000 });
    const User = mongoose.model('User', UserSchema, COLLECTIONS.USERS);
    const AuditLog = mongoose.model('AuditLog', AuditLogSchema, COLLECTIONS.AUDIT_LOGS);

    const existing = await User.findOne({ normalizedEmail: email });
    if (existing) {
      console.error('An account with this email already exists. Refusing to silently promote.');
      process.exitCode = 1;
      return;
    }

    const passwordHash = await argon2id({
      password,
      salt: randomBytes(16),
      parallelism: 1,
      iterations: 2,
      memorySize: 19_456,
      hashLength: 32,
      outputType: 'encoded',
    });

    const admin = await User.create({
      fullName,
      email,
      normalizedEmail: email,
      passwordHash,
      roles: ['SUPER_ADMIN'],
      accountStatus: 'ACTIVE',
      emailVerified: false,
      mfaEnabled: false,
    });

    await AuditLog.create({
      actorUserId: admin._id,
      actorRole: 'SUPER_ADMIN',
      action: 'ADMIN_BOOTSTRAP_CREATED',
      resourceType: 'users',
      resourceId: admin._id.toString(),
      outcome: 'SUCCESS',
    });

    console.log(`Super Admin created (${email}). Complete TOTP MFA enrollment on first Admin login.`);
  } finally {
    rl.close();
    await mongoose.disconnect();
  }
}

void createSuperAdmin();
