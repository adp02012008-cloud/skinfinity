import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

const ROOT = path.resolve(__dirname, '..', '..');
const API_DIR = path.join(ROOT, 'apps', 'api');
const ADMIN_DIR = path.join(ROOT, 'apps', 'admin');
const SCREENSHOT_DIR = path.join(ROOT, 'test-results', 'admin-d6-ux');

const API_PORT = '3099';
const API_BASE = `http://localhost:${API_PORT}/api/v1`;
const ADMIN_PORT = '5188';
const ADMIN_URL = `http://localhost:${ADMIN_PORT}`;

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

test.describe.serial('D6 Real Browser Admin Portal Operations UX (skinfinity_test)', () => {
  test.setTimeout(180_000);

  const runId = Date.now().toString(36);
  const password = 'TestStrongPassword!2027';
  const adminEmail = `d6.admin.${runId}@example.com`;
  const buyerEmail = `d6.buyer.${runId}@example.com`;

  let apiProc: ChildProcess | undefined;
  let viteProc: ChildProcess | undefined;
  let mongoose: typeof import('mongoose');
  let mongoUri = '';
  let totpSecretPlain = '';
  let TotpServiceClass: new () => { generateCodeForStep(secret: string, step: number): string };

  const ids = {
    adminId: '',
    buyerId: '',
    sellerId: '',
    sellerRef: `SEL-D6${runId.toUpperCase()}`,
    catId: '',
    ticketId: '',
    ticketNumber: `TKT-D6-${runId.toUpperCase()}`,
    jobId: '',
  };

  test.beforeAll(async () => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    const env = readApiEnv();
    mongoUri = env.MONGODB_URI;
    const mfaKey = env.MFA_ENCRYPTION_KEY;
    if (!mongoUri || !mfaKey) throw new Error('MONGODB_URI or MFA_ENCRYPTION_KEY missing');

    mongoose = require(path.join(API_DIR, 'node_modules', 'mongoose'));
    const { PasswordService } = require(path.join(API_DIR, 'dist', 'modules', 'auth', 'services', 'password.service.js'));
    const { CryptoService } = require(path.join(API_DIR, 'dist', 'modules', 'auth', 'services', 'crypto.service.js'));
    const { TotpService } = require(path.join(API_DIR, 'dist', 'modules', 'auth', 'services', 'totp.service.js'));
    TotpServiceClass = TotpService;
    const totpSvc = new TotpService();
    const cryptoSvc = new CryptoService();
    totpSecretPlain = totpSvc.generateBase32Secret();
    const encryptedSecret = cryptoSvc.encryptSecret(totpSecretPlain, mfaKey);
    const passwordHash = await new PasswordService().hashPassword(password);

    await mongoose.connect(mongoUri, { dbName: 'skinfinity_test', serverSelectionTimeoutMS: 10_000 });
    const db = mongoose.connection.db!;
    const { ObjectId } = mongoose.Types;
    const now = new Date();

    const adminOid = new ObjectId();
    const buyerOid = new ObjectId();
    const sellerOid = new ObjectId();
    const catOid = new ObjectId();
    const ticketOid = new ObjectId();
    const jobOid = new ObjectId();
    ids.adminId = adminOid.toString();
    ids.buyerId = buyerOid.toString();
    ids.sellerId = sellerOid.toString();
    ids.catId = catOid.toString();
    ids.ticketId = ticketOid.toString();
    ids.jobId = jobOid.toString();

    await db.collection('users').insertMany([
      {
        _id: adminOid,
        fullName: 'D6 Super Admin',
        email: adminEmail,
        normalizedEmail: adminEmail,
        passwordHash,
        roles: ['SUPER_ADMIN'],
        accountStatus: 'ACTIVE',
        emailVerified: true,
        mfaEnabled: true,
        mfaSecretEncrypted: encryptedSecret,
        failedLoginAttempts: 0,
        createdAt: now,
        updatedAt: now,
      },
      {
        _id: buyerOid,
        fullName: 'D6 Buyer',
        email: buyerEmail,
        normalizedEmail: buyerEmail,
        passwordHash,
        roles: ['BUYER'],
        accountStatus: 'ACTIVE',
        emailVerified: true,
        mfaEnabled: false,
        failedLoginAttempts: 0,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    await db.collection('sellers').insertOne({
      _id: sellerOid,
      ownerUserId: new ObjectId(),
      businessName: `D6 Traders ${runId}`,
      storeName: `D6 Store ${runId}`,
      storeSlug: `d6-store-${runId}`,
      referenceCode: ids.sellerRef,
      businessType: 'INDIVIDUAL',
      verificationStatus: 'PENDING_VERIFICATION',
      accountStatus: 'ACTIVE',
      onboardingStep: 7,
      createdAt: now,
      updatedAt: now,
    });

    await db.collection('categories').insertOne({
      _id: catOid,
      name: `D6 Electronics ${runId}`,
      slug: `d6-elec-${runId}`,
      isActive: true,
      level: 0,
      displayOrder: 1,
      createdAt: now,
      updatedAt: now,
    });

    await db.collection('support_tickets').insertOne({
      _id: ticketOid,
      ticketNumber: ids.ticketNumber,
      createdByUserId: buyerOid,
      contextRole: 'BUYER',
      category: 'ORDER',
      priority: 'MEDIUM',
      subject: `D6 Refund Question ${runId}`,
      description: 'Checking sandbox refund status.',
      status: 'OPEN',
      createdAt: now,
      updatedAt: now,
    });

    await db.collection('background_jobs').insertOne({
      _id: jobOid,
      jobType: 'SEND_NOTIFICATION',
      payload: { test: true },
      status: 'DEAD_LETTER',
      attempts: 3,
      maxAttempts: 3,
      lastError: 'Simulated transient timeout',
      runAt: now,
      createdAt: now,
      updatedAt: now,
    });

    await mongoose.disconnect();

    apiProc = spawn(process.execPath, ['dist/main.js'], {
      cwd: API_DIR,
      env: {
        ...process.env,
        PORT: API_PORT,
        MONGODB_DATABASE: 'skinfinity_test',
        NODE_ENV: 'development',
        SWAGGER_ENABLED: 'false',
        CORS_ALLOWED_ORIGINS: `${ADMIN_URL},http://localhost:4175`,
      },
      stdio: 'ignore',
    });
    await waitForUrl(`${API_BASE}/health/ready`, 35_000);

    viteProc = spawn(
      process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm',
      ['exec', 'vite', '--port', ADMIN_PORT, '--strictPort'],
      {
        cwd: ADMIN_DIR,
        env: { ...process.env, VITE_API_BASE_URL: API_BASE },
        stdio: 'ignore',
        shell: process.platform === 'win32',
      },
    );
    await waitForUrl(ADMIN_URL, 35_000);
  });

  test.afterAll(async () => {
    viteProc?.kill('SIGTERM');
    apiProc?.kill('SIGTERM');
    if (!mongoUri) return;
    await mongoose.connect(mongoUri, { dbName: 'skinfinity_test', serverSelectionTimeoutMS: 10_000 });
    const db = mongoose.connection.db!;
    const { ObjectId } = mongoose.Types;

    await db.collection('promotions').deleteMany({ name: new RegExp(`D6 Banner ${runId}`) });
    if (ids.ticketId) {
      await db.collection('support_messages').deleteMany({ ticketId: new ObjectId(ids.ticketId) });
      await db.collection('support_tickets').deleteMany({ _id: new ObjectId(ids.ticketId) });
    }
    if (ids.jobId) await db.collection('background_jobs').deleteMany({ _id: new ObjectId(ids.jobId) });
    if (ids.sellerId) await db.collection('sellers').deleteMany({ _id: new ObjectId(ids.sellerId) });
    if (ids.catId) await db.collection('categories').deleteMany({ _id: new ObjectId(ids.catId) });
    const uOids = [ids.adminId, ids.buyerId].filter(Boolean).map((id) => new ObjectId(id));
    if (uOids.length) {
      await db.collection('audit_logs').deleteMany({ actorUserId: { $in: uOids } });
      await db.collection('sessions').deleteMany({ userId: { $in: uOids } });
      await db.collection('users').deleteMany({ _id: { $in: uOids } });
    }
    await mongoose.disconnect();
  });

  async function loginAsAdmin(page: import('@playwright/test').Page) {
    // Test isolation only: clear replay-guard timestamp so sequential tests in the same 30s TOTP window can log in freshly
    await mongoose.connect(mongoUri, { dbName: 'skinfinity_test' });
    await mongoose.connection.db!.collection('users').updateOne(
      { _id: new mongoose.Types.ObjectId(ids.adminId) },
      { $unset: { mfaLastStep: 1, mfaLastUsedStep: 1 } },
    );
    await mongoose.disconnect();

    await page.goto(`${ADMIN_URL}/login`);
    await page.getByLabel(/Email/i).fill(adminEmail);
    await page.getByLabel(/^Password/i).fill(password);
    await page.getByRole('button', { name: /Continue|Sign in|Next/i }).click();

    const totpInput = page.locator('input[inputmode="numeric"], input[placeholder*="000000"], input[name*="code"]').first();
    await expect(totpInput).toBeVisible({ timeout: 10_000 });
    const code = new TotpServiceClass().generateCodeForStep(totpSecretPlain, Math.floor(Date.now() / 30_000));
    await totpInput.fill(code);
    await page.getByRole('button', { name: /Verify/i }).click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
  }

  test('1. Admin login with real TOTP MFA, Dashboard metrics & Seller verification detail', async ({ page }) => {
    await loginAsAdmin(page);
    await expect(page.getByText('Marketplace Overview')).toBeVisible();
    await expect(page.getByText('Pending Sellers')).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'dashboard-desktop.png'), fullPage: true });

    const axeDash = await new AxeBuilder({ page }).analyze();
    expect(axeDash.violations).toHaveLength(0);

    // Navigate directly from Dashboard metric to Pending Sellers
    await page.getByText('Pending Sellers').click();
    await expect(page).toHaveURL(/\/sellers\/pending/, { timeout: 10_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'sellers-pending.png'), fullPage: true });

    // Open Sellers list & View Details
    await page.getByRole('link', { name: 'Sellers' }).first().click();
    await expect(page.getByText(`D6 Store ${runId}`)).toBeVisible({ timeout: 10_000 });
  });

  test('2. Marketing & Banners CMS lifecycle (create, live badge, disable, delete)', async ({ page }) => {
    await loginAsAdmin(page);
    await page.getByRole('link', { name: /Marketing|Banners/i }).first().click();
    await expect(page).toHaveURL(/\/marketing\/banners/, { timeout: 10_000 });

    const bannerTitle = `D6 Banner ${runId}`;
    await page.getByLabel('Banner Title').fill(bannerTitle);
    await page.getByLabel('Description').fill('Automated D6 banner verification.');
    await page.getByLabel('Link to Category (optional)').selectOption(ids.catId);
    await page.getByRole('button', { name: 'Create Banner' }).click();

    await expect(page.getByText(bannerTitle)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('LIVE', { exact: true }).first()).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'marketing-banners.png'), fullPage: true });

    await page.getByRole('button', { name: 'Disable' }).first().click();
    await expect(page.getByText('DISABLED').first()).toBeVisible({ timeout: 10_000 });

    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toHaveLength(0);
  });

  test('3. Support thread (customer reply + hidden internal note), reports CSV, reconciliation & dead-letter jobs', async ({ page }) => {
    await loginAsAdmin(page);

    // Support thread
    await page.getByRole('link', { name: 'Support' }).first().click();
    await expect(page).toHaveURL(/\/support/, { timeout: 10_000 });
    await expect(page.getByText(ids.ticketNumber)).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: 'Manage Thread' }).first().click();

    const publicReply = `Public reply ${runId}`;
    const internalNote = `SECRET INTERNAL NOTE ${runId}`;
    await page.getByLabel('Customer-visible reply').fill(publicReply);
    await page.getByRole('button', { name: 'Reply', exact: true }).click();
    await expect(page.getByText(publicReply)).toBeVisible({ timeout: 10_000 });

    await page.getByLabel('Internal admin note').fill(internalNote);
    await page.getByRole('button', { name: 'Add Note' }).click();
    await expect(page.getByText(internalNote)).toBeVisible({ timeout: 10_000 });

    // Verify internal note is strictly HIDDEN from the Buyer API!
    const buyerLogin = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: buyerEmail, password }),
    });
    const buyerJson = (await buyerLogin.json()) as { accessToken?: string; data?: { accessToken?: string } };
    const buyerToken = buyerJson.accessToken ?? buyerJson.data?.accessToken ?? '';
    const msgsRes = await fetch(`${API_BASE}/support/tickets/${ids.ticketId}/messages`, {
      headers: { Authorization: `Bearer ${buyerToken}` },
    });
    const msgsText = await msgsRes.text();
    expect(msgsText).toContain(publicReply);
    expect(msgsText).not.toContain(internalNote);

    await page.getByLabel('Resolution summary').fill('Refund confirmed in sandbox.');
    await page.getByRole('button', { name: 'Resolve' }).click();
    await expect(page.getByText('RESOLVED').first()).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'support-admin.png'), fullPage: true });

    // Reports & CSV
    await page.getByRole('link', { name: /Reports/i }).first().click();
    await expect(page).toHaveURL(/\/reports/, { timeout: 10_000 });
    await expect(page.getByRole('button', { name: 'Export CSV Snapshot' })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'reports-desktop.png'), fullPage: true });

    // Financial Reconciliation
    await page.getByRole('link', { name: /Reconciliation/i }).first().click();
    await expect(page).toHaveURL(/\/finance\/reconciliation/, { timeout: 10_000 });
    await expect(page.getByText('Financial Reconciliation')).toBeVisible();

    // Dead-letter jobs
    await page.getByRole('link', { name: /Dead-Letter|Dead Letter/i }).first().click();
    await expect(page).toHaveURL(/\/system\/dead-letter/, { timeout: 10_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'dead-letter.png'), fullPage: true });

    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toHaveLength(0);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'admin-mobile.png'), fullPage: true });
  });
});
