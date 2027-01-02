import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

const ROOT = path.resolve(__dirname, '..', '..');
const API_DIR = path.join(ROOT, 'apps', 'api');
const SELLER_DIR = path.join(ROOT, 'apps', 'seller');
const SCREENSHOT_DIR = path.join(ROOT, 'test-results', 'seller-d2-ux');

const API_PORT = '3099';
const API_BASE = `http://localhost:${API_PORT}/api/v1`;
const SELLER_PORT = '5184';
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

test.describe.serial('D2 Real Browser Seller Registration, Onboarding & Product UX (skinfinity_test)', () => {
  test.setTimeout(180_000);

  const runId = Date.now().toString(36);
  const password = 'TestStrongPassword!2027';
  const regEmail = `d2.reg.${runId}@example.com`;
  const approvedEmail = `d2.app.${runId}@example.com`;
  const otherSellerEmail = `d2.other.${runId}@example.com`;

  let apiProc: ChildProcess | undefined;
  let viteProc: ChildProcess | undefined;
  let mongoose: typeof import('mongoose');
  let mongoUri = '';

  const ids = {
    categoryId: '',
    approvedSellerUserId: '',
    approvedSellerId: '',
    otherSellerUserId: '',
    otherSellerId: '',
    otherProductId: '',
    otherSku: `OTHER-ISO-${runId.toUpperCase()}`,
    createdProductRef: '',
    createdProductId: '',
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

    const catOid = new ObjectId();
    ids.categoryId = catOid.toString();
    await db.collection('categories').insertOne({
      _id: catOid,
      name: `D2 Apparel ${runId}`,
      slug: `d2-apparel-${runId}`,
      isActive: true,
      level: 0,
      sortOrder: 99,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Approved Seller A
    const appUserOid = new ObjectId();
    const appSellerOid = new ObjectId();
    ids.approvedSellerUserId = appUserOid.toString();
    ids.approvedSellerId = appSellerOid.toString();
    await db.collection('users').insertOne({
      _id: appUserOid,
      fullName: 'D2 Approved Seller',
      email: approvedEmail,
      normalizedEmail: approvedEmail.toLowerCase(),
      passwordHash,
      roles: ['SELLER_OWNER'],
      accountStatus: 'ACTIVE',
      emailVerified: true,
      mfaEnabled: false,
      failedLoginAttempts: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await db.collection('sellers').insertOne({
      _id: appSellerOid,
      ownerUserId: appUserOid,
      businessName: `D2 Store ${runId}`,
      storeName: `D2 Store ${runId}`,
      storeSlug: `d2-store-${runId}`,
      businessType: 'INDIVIDUAL',
      verificationStatus: 'APPROVED',
      accountStatus: 'ACTIVE',
      onboardingStep: 7,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await db.collection('seller_memberships').insertOne({
      sellerId: appSellerOid,
      userId: appUserOid,
      sellerRole: 'SELLER_OWNER',
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Other Seller B (for cross-seller search isolation test)
    const othUserOid = new ObjectId();
    const othSellerOid = new ObjectId();
    const othProdOid = new ObjectId();
    const othListingOid = new ObjectId();
    ids.otherSellerUserId = othUserOid.toString();
    ids.otherSellerId = othSellerOid.toString();
    ids.otherProductId = othProdOid.toString();
    await db.collection('users').insertOne({
      _id: othUserOid,
      fullName: 'Other Seller B',
      email: otherSellerEmail,
      normalizedEmail: otherSellerEmail.toLowerCase(),
      passwordHash,
      roles: ['SELLER_OWNER'],
      accountStatus: 'ACTIVE',
      emailVerified: true,
      mfaEnabled: false,
      failedLoginAttempts: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await db.collection('sellers').insertOne({
      _id: othSellerOid,
      ownerUserId: othUserOid,
      businessName: `Other Store ${runId}`,
      storeName: `Other Store ${runId}`,
      storeSlug: `other-store-${runId}`,
      businessType: 'INDIVIDUAL',
      verificationStatus: 'APPROVED',
      accountStatus: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await db.collection('seller_memberships').insertOne({
      sellerId: othSellerOid,
      userId: othUserOid,
      sellerRole: 'SELLER_OWNER',
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await db.collection('products').insertOne({
      _id: othProdOid,
      name: `Secret Other Product ${runId}`,
      slug: `secret-other-${runId}`,
      description: 'Must never appear in Seller A search results.',
      categoryId: catOid,
      attributes: {},
      imageAssetIds: [],
      createdBySellerId: othSellerOid,
      approvalStatus: 'DRAFT',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await db.collection('seller_listings').insertOne({
      _id: othListingOid,
      sellerId: othSellerOid,
      productId: othProdOid,
      variantId: null,
      sellerSku: ids.otherSku,
      sellingPricePaise: 10000,
      mrpPaise: 20000,
      currency: 'INR',
      listingStatus: 'DRAFT',
      fulfilmentType: 'SELLER_MANAGED',
      returnWindowDays: 7,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await mongoose.disconnect();

    // Start real NestJS API exclusively on skinfinity_test
    apiProc = spawn(process.execPath, ['dist/main.js'], {
      cwd: API_DIR,
      env: {
        ...process.env,
        PORT: API_PORT,
        MONGODB_DATABASE: 'skinfinity_test',
        NODE_ENV: 'development',
        SWAGGER_ENABLED: 'false',
        CORS_ALLOWED_ORIGINS: `${SELLER_URL},http://localhost:4174`,
      },
      stdio: 'ignore',
    });
    await waitForUrl(`${API_BASE}/health/ready`, 35_000);

    // Start Seller Vite dev server pointing straight at localhost:3099
    viteProc = spawn(
      process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm',
      ['exec', 'vite', '--port', SELLER_PORT, '--strictPort'],
      {
        cwd: SELLER_DIR,
        env: { ...process.env, VITE_API_BASE_URL: API_BASE },
        stdio: 'ignore',
        shell: process.platform === 'win32',
      },
    );
    await waitForUrl(SELLER_URL, 35_000);
  });

  test.afterAll(async () => {
    viteProc?.kill('SIGTERM');
    apiProc?.kill('SIGTERM');
    if (!mongoUri) return;
    await mongoose.connect(mongoUri, { dbName: 'skinfinity_test', serverSelectionTimeoutMS: 10_000 });
    const db = mongoose.connection.db!;
    const { ObjectId } = mongoose.Types;

    const regUsers = await db.collection('users').find({ email: regEmail }).toArray();
    const userOids = [
      ...regUsers.map((u) => u._id),
      ...(ids.approvedSellerUserId ? [new ObjectId(ids.approvedSellerUserId)] : []),
      ...(ids.otherSellerUserId ? [new ObjectId(ids.otherSellerUserId)] : []),
    ];
    const memberships = userOids.length
      ? await db.collection('seller_memberships').find({ userId: { $in: userOids } }).toArray()
      : [];
    const sellerOids = Array.from(
      new Set([
        ...memberships.map((m) => m.sellerId.toString()),
        ids.approvedSellerId,
        ids.otherSellerId,
      ].filter(Boolean)),
    ).map((s) => new ObjectId(s));

    if (sellerOids.length) {
      const prods = await db.collection('products').find({ createdBySellerId: { $in: sellerOids } }).toArray();
      const pOids = prods.map((p) => p._id);
      if (pOids.length) {
        const listings = await db.collection('seller_listings').find({ productId: { $in: pOids } }).toArray();
        const lOids = listings.map((l) => l._id);
        if (lOids.length) {
          await db.collection('inventory_movements').deleteMany({ listingId: { $in: lOids } });
          await db.collection('inventory').deleteMany({ listingId: { $in: lOids } });
        }
        await db.collection('seller_listings').deleteMany({ productId: { $in: pOids } });
        await db.collection('product_variants').deleteMany({ productId: { $in: pOids } });
        await db.collection('product_revisions').deleteMany({ productId: { $in: pOids } });
        await db.collection('products').deleteMany({ _id: { $in: pOids } });
      }
      await db.collection('seller_memberships').deleteMany({ sellerId: { $in: sellerOids } });
      await db.collection('sellers').deleteMany({ _id: { $in: sellerOids } });
    }
    if (ids.categoryId) await db.collection('categories').deleteMany({ _id: new ObjectId(ids.categoryId) });
    if (userOids.length) {
      await db.collection('sessions').deleteMany({ userId: { $in: userOids } });
      await db.collection('users').deleteMany({ _id: { $in: userOids } });
    }
    await mongoose.disconnect();
  });

  test('1. Real browser Seller registration, Show/Hide password, contact prefill & SEL- auto-reference', async ({ page }) => {
    await page.goto(`${SELLER_URL}/register`);
    await page.getByLabel('Full Name').fill('D2 Browser Seller');
    await page.getByLabel('Phone Number').fill('+919999000444');
    await page.getByLabel('Email Address').fill(regEmail);

    const pwInput = page.getByLabel('Password (min 15 chars)');
    await pwInput.fill(password);
    expect(await pwInput.getAttribute('type')).toBe('password');
    await page.getByRole('button', { name: 'Show password' }).click();
    expect(await pwInput.getAttribute('type')).toBe('text');
    await page.getByRole('button', { name: 'Hide password' }).click();
    expect(await pwInput.getAttribute('type')).toBe('password');

    await page.getByLabel('Confirm Password').fill(password);
    await page.getByLabel('Legal Business Name').fill(`D2 Browser Traders ${runId}`);
    await page.getByLabel('Store Display Name').fill(`D2 Browser Store ${runId}`);
    await page.getByRole('checkbox').check();

    await page.getByRole('button', { name: /Create Seller Account|Register/i }).click();

    // Advances to Step 2 — Business Details with prefilled email & phone!
    await expect(page.getByText(/Step 2 of 7/i)).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'onboarding-step2.png'), fullPage: true });

    // Verify contact email prefilled from registration
    const contactEmailInput = page.locator('input[type="email"]');
    if (await contactEmailInput.count()) {
      expect(await contactEmailInput.first().inputValue()).toBe(regEmail);
    }

    // Verify automatic SEL-XXXXXX reference persisted in MongoDB
    await mongoose.connect(mongoUri, { dbName: 'skinfinity_test' });
    const db = mongoose.connection.db!;
    const u = await db.collection('users').findOne({ email: regEmail });
    const m = await db.collection('seller_memberships').findOne({ userId: u!._id });
    const s = await db.collection('sellers').findOne({ _id: m!.sellerId });
    expect(s?.referenceCode).toMatch(/^SEL-\d{6,}$/);
    await mongoose.disconnect();

    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toHaveLength(0);
  });

  test('2. Real browser Approved Seller login, Unified Add Product, auto PRD/SKU, search & cross-seller isolation', async ({ page }) => {
    await page.goto(`${SELLER_URL}/login`);
    await page.getByLabel('Email address').fill(approvedEmail);
    const pw = page.getByLabel('Password', { exact: true });
    await pw.fill(password);
    await page.getByRole('button', { name: 'Show password' }).click();
    expect(await pw.getAttribute('type')).toBe('text');
    await page.getByRole('button', { name: 'Sign in' }).click();

    // Status-based redirect directly to /dashboard
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'seller-dashboard.png'), fullPage: true });

    // Navigate to Add Product via real sidebar link & verify NO manual SKU input exists
    await page.getByRole('link', { name: 'Add Product' }).first().click();
    await expect(page).toHaveURL(/\/products\/new/, { timeout: 10_000 });
    await expect(page.getByText('SKU will be assigned automatically.')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByLabel('Seller SKU')).toHaveCount(0);

    // Fill simple product via real browser controls
    const prodName = `D2 Classic Tee ${runId}`;
    await page.getByLabel('Product Name').fill(prodName);
    await page.locator('#uCat').selectOption(ids.categoryId);
    await page.locator('#uDesc').fill('Soft cotton t-shirt created via real Playwright browser interaction.');
    await page.getByLabel('MRP (₹)').fill('1000');
    await page.getByLabel(/Selling Price \(₹\)/).fill('750');
    // Automatic 25% discount calculated immediately in UI!
    await expect(page.getByText(/25% off/i).first()).toBeVisible();

    await page.getByRole('button', { name: 'Save Draft' }).click();
    await expect(page).toHaveURL(/\/products$/, { timeout: 15_000 });
    await expect(page.getByText(prodName)).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'products-list.png'), fullPage: true });

    // Verify PRD- reference & auto-SKU persisted in MongoDB
    await mongoose.connect(mongoUri, { dbName: 'skinfinity_test' });
    const db = mongoose.connection.db!;
    const pDoc = await db.collection('products').findOne({ name: prodName });
    expect(pDoc?.referenceCode).toMatch(/^PRD-\d{6,}$/);
    ids.createdProductRef = pDoc!.referenceCode;
    ids.createdProductId = pDoc!._id.toString();
    const lDoc = await db.collection('seller_listings').findOne({ productId: pDoc!._id });
    expect(lDoc?.sellerSku).toMatch(/^[A-Z0-9]+-[A-Z0-9]+-\d{5,}$/);
    await mongoose.disconnect();

    // Search by auto-generated PRD- reference
    const searchBox = page.getByPlaceholder('Search by name, SKU, or ref...');
    await searchBox.fill(ids.createdProductRef);
    await expect(page.getByText(prodName)).toBeVisible({ timeout: 10_000 });

    // Cross-seller SKU isolation: searching Seller B's SKU must return NO results!
    await searchBox.fill(ids.otherSku);
    await expect(page.getByText(`Secret Other Product ${runId}`)).toHaveCount(0);
    await expect(page.getByText('No products yet')).toBeVisible({ timeout: 10_000 });

    // Clear search and test mobile viewport responsiveness (390x844)
    await page.getByRole('button', { name: 'Clear' }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'products-mobile.png'), fullPage: true });

    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toHaveLength(0);
  });
});
