import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

const ROOT = path.resolve(__dirname, '..', '..');
const API_DIR = path.join(ROOT, 'apps', 'api');
const BUYER_DIR = path.join(ROOT, 'apps', 'buyer');
const SELLER_DIR = path.join(ROOT, 'apps', 'seller');
const SCREENSHOT_DIR = path.join(ROOT, 'test-results', 'shared-d7-ux');

const API_PORT = '3099';
const API_BASE = `http://localhost:${API_PORT}/api/v1`;
const BUYER_PORT = '5189';
const BUYER_URL = `http://localhost:${BUYER_PORT}`;
const SELLER_PORT = '5190';
const SELLER_URL = `http://localhost:${SELLER_PORT}`;

function readApiEnv(): Record<string, string> {
  const text = fs.readFileSync(path.join(API_DIR, '.env'), 'utf8');
  const map: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const idx = line.indexOf('=');
    if (idx > 0 && !line.trim().startsWith('#')) {
      map[line.slice(0, idx).trim()] = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
    }
  }
  return map;
}

async function waitForUrl(url: string, timeoutMs = 40_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

test.describe.serial('D7 Shared Navigation, Notifications, A11y & Responsive UX (skinfinity_test)', () => {
  test.setTimeout(180_000);

  const runId = Date.now().toString(36);
  const password = 'TestStrongPassword!2027';
  const buyerEmail = `d7.buyer.${runId}@example.com`;
  const sellerAEmail = `d7.sellera.${runId}@example.com`;
  const sellerBEmail = `d7.sellerb.${runId}@example.com`;

  let apiProc: ChildProcess | undefined;
  let buyerProc: ChildProcess | undefined;
  let sellerProc: ChildProcess | undefined;
  let mongoose: typeof import('mongoose');
  let mongoUri = '';

  const ids = {
    buyerId: '',
    sellerAUserId: '',
    sellerAId: '',
    sellerBUserId: '',
    sellerBId: '',
    notifIds: [] as string[],
  };

  test.beforeAll(async () => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    const env = readApiEnv();
    mongoUri = env.MONGODB_URI;
    if (!mongoUri) throw new Error('MONGODB_URI missing');

    mongoose = require(path.join(API_DIR, 'node_modules', 'mongoose'));
    const { PasswordService } = require(path.join(API_DIR, 'dist', 'modules', 'auth', 'services', 'password.service.js'));
    const passwordHash = await new PasswordService().hashPassword(password);

    await mongoose.connect(mongoUri, { dbName: 'skinfinity_test', serverSelectionTimeoutMS: 10_000 });
    const db = mongoose.connection.db!;
    const { ObjectId } = mongoose.Types;
    const now = new Date();

    const buyerOid = new ObjectId();
    const sAUserOid = new ObjectId();
    const sAOid = new ObjectId();
    const sBUserOid = new ObjectId();
    const sBOid = new ObjectId();
    ids.buyerId = buyerOid.toString();
    ids.sellerAUserId = sAUserOid.toString();
    ids.sellerAId = sAOid.toString();
    ids.sellerBUserId = sBUserOid.toString();
    ids.sellerBId = sBOid.toString();

    await db.collection('users').insertMany([
      { _id: buyerOid, fullName: 'D7 Buyer', email: buyerEmail, normalizedEmail: buyerEmail, passwordHash, roles: ['BUYER'], accountStatus: 'ACTIVE', emailVerified: true, mfaEnabled: false, failedLoginAttempts: 0, createdAt: now, updatedAt: now },
      { _id: sAUserOid, fullName: 'D7 Seller A', email: sellerAEmail, normalizedEmail: sellerAEmail, passwordHash, roles: ['SELLER_OWNER'], accountStatus: 'ACTIVE', emailVerified: true, mfaEnabled: false, failedLoginAttempts: 0, createdAt: now, updatedAt: now },
      { _id: sBUserOid, fullName: 'D7 Seller B', email: sellerBEmail, normalizedEmail: sellerBEmail, passwordHash, roles: ['SELLER_OWNER'], accountStatus: 'ACTIVE', emailVerified: true, mfaEnabled: false, failedLoginAttempts: 0, createdAt: now, updatedAt: now },
    ]);

    await db.collection('sellers').insertMany([
      { _id: sAOid, ownerUserId: sAUserOid, businessName: `D7 Alpha ${runId}`, storeName: `D7 Alpha ${runId}`, storeSlug: `d7-alpha-${runId}`, businessType: 'INDIVIDUAL', verificationStatus: 'APPROVED', accountStatus: 'ACTIVE', onboardingStep: 7, createdAt: now, updatedAt: now },
      { _id: sBOid, ownerUserId: sBUserOid, businessName: `D7 Beta ${runId}`, storeName: `D7 Beta ${runId}`, storeSlug: `d7-beta-${runId}`, businessType: 'INDIVIDUAL', verificationStatus: 'APPROVED', accountStatus: 'ACTIVE', onboardingStep: 7, createdAt: now, updatedAt: now },
    ]);

    await db.collection('seller_memberships').insertMany([
      { sellerId: sAOid, userId: sAUserOid, sellerRole: 'SELLER_OWNER', permissionCodes: ['order.read', 'order.manage', 'product.read', 'product.manage'], status: 'ACTIVE', createdAt: now, updatedAt: now },
      { sellerId: sBOid, userId: sBUserOid, sellerRole: 'SELLER_OWNER', permissionCodes: ['order.read', 'order.manage', 'product.read', 'product.manage'], status: 'ACTIVE', createdAt: now, updatedAt: now },
    ]);

    const n1 = new ObjectId();
    const n2 = new ObjectId();
    const n3 = new ObjectId();
    const n4 = new ObjectId();
    ids.notifIds = [n1.toString(), n2.toString(), n3.toString(), n4.toString()];

    await db.collection('notifications').insertMany([
      { _id: n1, recipientUserId: sAUserOid, sellerId: sAOid, notificationType: 'LOW_STOCK', title: `Low stock alert ${runId}`, message: 'SKU D7-TEST has 2 units left.', isRead: false, createdAt: now, updatedAt: now },
      { _id: n2, recipientUserId: sAUserOid, sellerId: sAOid, notificationType: 'PRODUCT_APPROVED', title: `Product approved ${runId}`, message: 'Your product is now approved.', isRead: false, createdAt: new Date(now.getTime() - 1000), updatedAt: now },
      { _id: n3, recipientUserId: sBUserOid, sellerId: sBOid, notificationType: 'LOW_STOCK', title: `Secret Seller B alert ${runId}`, message: 'Must never appear for Seller A.', isRead: false, createdAt: now, updatedAt: now },
      { _id: n4, recipientUserId: buyerOid, notificationType: 'ORDER_CONFIRMED', title: `Buyer order confirmed ${runId}`, message: 'Your sandbox order is confirmed.', isRead: false, createdAt: now, updatedAt: now },
    ]);

    await mongoose.disconnect();

    apiProc = spawn(process.execPath, ['dist/main.js'], {
      cwd: API_DIR,
      env: {
        ...process.env,
        PORT: API_PORT,
        MONGODB_DATABASE: 'skinfinity_test',
        NODE_ENV: 'development',
        SWAGGER_ENABLED: 'false',
        CORS_ALLOWED_ORIGINS: `${BUYER_URL},${SELLER_URL},http://localhost:4173,http://localhost:4174`,
      },
      stdio: 'ignore',
    });
    await waitForUrl(`${API_BASE}/health/ready`, 35_000);

    buyerProc = spawn(
      process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm',
      ['exec', 'vite', '--port', BUYER_PORT, '--strictPort'],
      { cwd: BUYER_DIR, env: { ...process.env, VITE_API_BASE_URL: API_BASE }, stdio: 'ignore', shell: process.platform === 'win32' },
    );
    sellerProc = spawn(
      process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm',
      ['exec', 'vite', '--port', SELLER_PORT, '--strictPort'],
      { cwd: SELLER_DIR, env: { ...process.env, VITE_API_BASE_URL: API_BASE }, stdio: 'ignore', shell: process.platform === 'win32' },
    );
    await Promise.all([waitForUrl(BUYER_URL, 35_000), waitForUrl(SELLER_URL, 35_000)]);
  });

  test.afterAll(async () => {
    buyerProc?.kill('SIGTERM');
    sellerProc?.kill('SIGTERM');
    apiProc?.kill('SIGTERM');
    if (!mongoUri) return;
    await mongoose.connect(mongoUri, { dbName: 'skinfinity_test', serverSelectionTimeoutMS: 10_000 });
    const db = mongoose.connection.db!;
    const { ObjectId } = mongoose.Types;
    const uOids = [ids.buyerId, ids.sellerAUserId, ids.sellerBUserId].filter(Boolean).map((id) => new ObjectId(id));
    const sOids = [ids.sellerAId, ids.sellerBId].filter(Boolean).map((id) => new ObjectId(id));
    if (ids.notifIds.length) await db.collection('notifications').deleteMany({ _id: { $in: ids.notifIds.map((id) => new ObjectId(id)) } });
    if (sOids.length) {
      await db.collection('seller_memberships').deleteMany({ sellerId: { $in: sOids } });
      await db.collection('sellers').deleteMany({ _id: { $in: sOids } });
    }
    if (uOids.length) {
      await db.collection('sessions').deleteMany({ userId: { $in: uOids } });
      await db.collection('users').deleteMany({ _id: { $in: uOids } });
    }
    await mongoose.disconnect();
  });

  test('1. Seller notifications canonical endpoint, mark read, mark all read, MongoDB persistence & cross-seller isolation', async ({ page }) => {
    // Unauthenticated protected route redirects to /login
    await page.goto(`${SELLER_URL}/notifications`);
    await expect(page).toHaveURL(/\/login/, { timeout: 10_000 });

    // Login as Seller A
    await page.getByLabel('Email address').fill(sellerAEmail);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });

    await page.getByRole('link', { name: 'Notifications' }).first().click();
    await expect(page).toHaveURL(/\/notifications/, { timeout: 10_000 });
    await expect(page.getByText(`Low stock alert ${runId}`)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(`Product approved ${runId}`)).toBeVisible();
    // Cross-seller isolation: Seller B alert NEVER appears!
    await expect(page.getByText(`Secret Seller B alert ${runId}`)).toHaveCount(0);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'seller-notifications.png'), fullPage: true });

    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toHaveLength(0);

    // Mark first notification read -> unread becomes 1
    await page.getByRole('button', { name: 'Mark read' }).first().click();
    await expect(page.getByText('1', { exact: true }).first()).toBeVisible({ timeout: 10_000 });

    // Mark all read -> unread becomes 0
    await page.getByRole('button', { name: 'Mark all as read' }).click();
    await expect(page.getByText('0', { exact: true }).first()).toBeVisible({ timeout: 10_000 });

    // Verify MongoDB persistence (Seller A both read; Seller B untouched!)
    await mongoose.connect(mongoUri, { dbName: 'skinfinity_test' });
    const db = mongoose.connection.db!;
    const aUnread = await db.collection('notifications').countDocuments({ recipientUserId: new mongoose.Types.ObjectId(ids.sellerAUserId), isRead: false });
    const bUnread = await db.collection('notifications').countDocuments({ recipientUserId: new mongoose.Types.ObjectId(ids.sellerBUserId), isRead: false });
    expect(aUnread).toBe(0);
    expect(bUnread).toBe(1);
    await mongoose.disconnect();

    // Mobile drawer navigation at 390x844
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: /menu/i }).first().click();
    await page.getByRole('link', { name: 'Inventory' }).last().click();
    await expect(page).toHaveURL(/\/inventory/, { timeout: 10_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'seller-mobile-nav.png'), fullPage: true });
  });

  test('2. Buyer notifications isolation, responsive 6-viewport overflow audit & Axe check', async ({ page }) => {
    await page.goto(`${BUYER_URL}/login`);
    await page.getByLabel(/Email/i).fill(buyerEmail);
    await page.getByLabel(/^Password/i).fill(password);
    await page.getByRole('button', { name: /Sign in/i }).click();
    await expect(page).toHaveURL(/\/(account)?$/, { timeout: 15_000 });

    // Verify notifications page isolated to Buyer
    await page.getByRole('link', { name: /Notifications/i }).first().click();
    await expect(page).toHaveURL(/\/(account\/)?notifications/, { timeout: 10_000 });
    await expect(page.getByText(`Buyer order confirmed ${runId}`)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(`Low stock alert ${runId}`)).toHaveCount(0);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'buyer-notifications.png'), fullPage: true });

    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toHaveLength(0);

    // Check zero horizontal overflow across 6 standard viewports on Buyer Home
    await page.getByRole('link', { name: /Sk infinity/i }).first().click();
    const viewports = [
      { width: 360, height: 800 },
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1366, height: 768 },
      { width: 1440, height: 900 },
    ];
    for (const vp of viewports) {
      await page.setViewportSize(vp);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `Horizontal overflow at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(2);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'buyer-mobile-390.png'), fullPage: true });
  });
});
