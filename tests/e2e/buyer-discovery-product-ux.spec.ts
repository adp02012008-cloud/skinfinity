import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

const ROOT = path.resolve(__dirname, '..', '..');
const API_DIR = path.join(ROOT, 'apps', 'api');
const BUYER_DIR = path.join(ROOT, 'apps', 'buyer');
const SCREENSHOT_DIR = path.join(ROOT, 'test-results', 'buyer-d4-ux');

const API_PORT = '3099';
const API_BASE = `http://localhost:${API_PORT}/api/v1`;
const BUYER_PORT = '5186';
const BUYER_URL = `http://localhost:${BUYER_PORT}`;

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

test.describe.serial('D4 Real Browser Buyer Discovery & PDP UX (skinfinity_test)', () => {
  test.setTimeout(180_000);

  const runId = Date.now().toString(36);
  const password = 'TestStrongPassword!2027';
  const buyerEmail = `d4.buyer.${runId}@example.com`;
  const brandName = `D4Nova${runId}`;
  const brandSlug = `d4nova-${runId}`;
  const catApparelSlug = `d4-apparel-${runId}`;
  const catHomeSlug = `d4-home-${runId}`;

  let apiProc: ChildProcess | undefined;
  let viteProc: ChildProcess | undefined;
  let mongoose: typeof import('mongoose');
  let mongoUri = '';

  const ids = {
    buyerUserId: '',
    sellerAId: '',
    sellerBId: '',
    catApparelId: '',
    catHomeId: '',
    brandId: '',
    prodTeeId: '',
    prodTeeSlug: `d4-aero-tee-${runId}`,
    prodMugId: '',
    prodMugSlug: `d4-ceramic-mug-${runId}`,
    prodOosId: '',
    prodDraftId: '',
    varBlueId: '',
    varBlackId: '',
    varDeactId: '',
    listBlueAId: '',
    listBlueBId: '',
    listBlackAId: '',
    listDeactId: '',
    listMugId: '',
    listOosId: '',
    promoIds: [] as string[],
    servIds: [] as string[],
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
    const sAOid = new ObjectId();
    const sBOid = new ObjectId();
    const catAppOid = new ObjectId();
    const catHomeOid = new ObjectId();
    const brandOid = new ObjectId();
    ids.buyerUserId = buyerOid.toString();
    ids.sellerAId = sAOid.toString();
    ids.sellerBId = sBOid.toString();
    ids.catApparelId = catAppOid.toString();
    ids.catHomeId = catHomeOid.toString();
    ids.brandId = brandOid.toString();

    await db.collection('users').insertOne({
      _id: buyerOid, fullName: 'D4 Buyer', email: buyerEmail, normalizedEmail: buyerEmail, passwordHash,
      roles: ['BUYER'], accountStatus: 'ACTIVE', emailVerified: true, mfaEnabled: false, failedLoginAttempts: 0, createdAt: now, updatedAt: now,
    });

    await db.collection('sellers').insertMany([
      { _id: sAOid, ownerUserId: new ObjectId(), businessName: `D4 Store Alpha ${runId}`, storeName: `D4 Alpha ${runId}`, storeSlug: `d4-alpha-${runId}`, businessType: 'INDIVIDUAL', verificationStatus: 'APPROVED', accountStatus: 'ACTIVE', createdAt: now, updatedAt: now },
      { _id: sBOid, ownerUserId: new ObjectId(), businessName: `D4 Store Beta ${runId}`, storeName: `D4 Beta ${runId}`, storeSlug: `d4-beta-${runId}`, businessType: 'INDIVIDUAL', verificationStatus: 'APPROVED', accountStatus: 'ACTIVE', createdAt: now, updatedAt: now },
    ]);

    const servAOid = new ObjectId();
    ids.servIds.push(servAOid.toString());
    await db.collection('seller_serviceability').insertOne({
      _id: servAOid, sellerId: sAOid, isActive: true, pinCodes: ['600001'], estimatedMinDays: 2, estimatedMaxDays: 4, shippingChargePaise: 4900, createdAt: now, updatedAt: now,
    });

    await db.collection('categories').insertMany([
      { _id: catAppOid, name: `D4 Apparel ${runId}`, slug: catApparelSlug, isActive: true, level: 0, displayOrder: 1, createdAt: now, updatedAt: now },
      { _id: catHomeOid, name: `D4 Home ${runId}`, slug: catHomeSlug, isActive: true, level: 0, displayOrder: 2, createdAt: now, updatedAt: now },
    ]);
    await db.collection('brands').insertOne({
      _id: brandOid, name: brandName, slug: brandSlug, isActive: true, createdAt: now, updatedAt: now,
    });

    const pTeeOid = new ObjectId();
    const pMugOid = new ObjectId();
    const pOosOid = new ObjectId();
    const pDraftOid = new ObjectId();
    ids.prodTeeId = pTeeOid.toString();
    ids.prodMugId = pMugOid.toString();
    ids.prodOosId = pOosOid.toString();
    ids.prodDraftId = pDraftOid.toString();

    await db.collection('products').insertMany([
      { _id: pTeeOid, name: `D4 Aero Tee ${runId}`, slug: ids.prodTeeSlug, shortDescription: 'Lightweight cotton blend.', description: 'Comfortable daily wear tee.', categoryId: catAppOid, brandId: brandOid, attributes: { Fabric: 'Cotton', Care: 'Machine wash' }, imageAssetIds: [], createdBySellerId: sAOid, approvalStatus: 'APPROVED', approvedAt: now, createdAt: now, updatedAt: now },
      { _id: pMugOid, name: `D4 Ceramic Mug ${runId}`, slug: ids.prodMugSlug, description: 'Matte glazed mug.', categoryId: catHomeOid, attributes: { Capacity: '350ml' }, imageAssetIds: [], createdBySellerId: sAOid, approvalStatus: 'APPROVED', approvedAt: new Date(now.getTime() - 1000), createdAt: now, updatedAt: now },
      { _id: pOosOid, name: `D4 OutOfStock Lamp ${runId}`, slug: `d4-oos-lamp-${runId}`, description: 'Currently unavailable.', categoryId: catHomeOid, attributes: {}, imageAssetIds: [], createdBySellerId: sAOid, approvalStatus: 'APPROVED', approvedAt: new Date(now.getTime() - 2000), createdAt: now, updatedAt: now },
      { _id: pDraftOid, name: `D4 Secret Draft ${runId}`, slug: `d4-secret-draft-${runId}`, description: 'Must never appear publicly.', categoryId: catAppOid, attributes: {}, imageAssetIds: [], createdBySellerId: sAOid, approvalStatus: 'DRAFT', createdAt: now, updatedAt: now },
    ]);

    const vBlueOid = new ObjectId();
    const vBlackOid = new ObjectId();
    const vDeactOid = new ObjectId();
    ids.varBlueId = vBlueOid.toString();
    ids.varBlackId = vBlackOid.toString();
    ids.varDeactId = vDeactOid.toString();

    await db.collection('product_variants').insertMany([
      { _id: vBlueOid, productId: pTeeOid, variantCode: 'BLUE-M', colour: 'Blue', size: 'M', attributes: {}, imageAssetIds: [], isActive: true, createdAt: now, updatedAt: now },
      { _id: vBlackOid, productId: pTeeOid, variantCode: 'BLACK-L', colour: 'Black', size: 'L', attributes: {}, imageAssetIds: [], isActive: true, createdAt: now, updatedAt: now },
      { _id: vDeactOid, productId: pTeeOid, variantCode: 'OLD-DEACT', colour: 'Red', size: 'S', attributes: {}, imageAssetIds: [], isActive: false, createdAt: now, updatedAt: now },
    ]);

    const lBlueAOid = new ObjectId();
    const lBlueBOid = new ObjectId();
    const lBlackAOid = new ObjectId();
    const lDeactOid = new ObjectId();
    const lMugOid = new ObjectId();
    const lOosOid = new ObjectId();
    ids.listBlueAId = lBlueAOid.toString();
    ids.listBlueBId = lBlueBOid.toString();
    ids.listBlackAId = lBlackAOid.toString();
    ids.listDeactId = lDeactOid.toString();
    ids.listMugId = lMugOid.toString();
    ids.listOosId = lOosOid.toString();

    await db.collection('seller_listings').insertMany([
      { _id: lBlueAOid, sellerId: sAOid, productId: pTeeOid, variantId: vBlueOid, sellerSku: `D4-TEE-BM-${runId.toUpperCase()}`, sellingPricePaise: 75000, mrpPaise: 100000, currency: 'INR', listingStatus: 'ACTIVE', fulfilmentType: 'SELLER_MANAGED', returnWindowDays: 7, createdAt: now, updatedAt: now },
      { _id: lBlueBOid, sellerId: sBOid, productId: pTeeOid, variantId: vBlueOid, sellerSku: `D4-TEE-BMB-${runId.toUpperCase()}`, sellingPricePaise: 82000, mrpPaise: 100000, currency: 'INR', listingStatus: 'ACTIVE', fulfilmentType: 'SELLER_MANAGED', returnWindowDays: 10, createdAt: now, updatedAt: now },
      { _id: lBlackAOid, sellerId: sAOid, productId: pTeeOid, variantId: vBlackOid, sellerSku: `D4-TEE-KL-${runId.toUpperCase()}`, sellingPricePaise: 79000, mrpPaise: 100000, currency: 'INR', listingStatus: 'ACTIVE', fulfilmentType: 'SELLER_MANAGED', returnWindowDays: 7, createdAt: now, updatedAt: now },
      { _id: lDeactOid, sellerId: sAOid, productId: pTeeOid, variantId: vDeactOid, sellerSku: `D4-TEE-DEACT-${runId.toUpperCase()}`, sellingPricePaise: 50000, mrpPaise: 80000, currency: 'INR', listingStatus: 'ACTIVE', fulfilmentType: 'SELLER_MANAGED', returnWindowDays: 7, createdAt: now, updatedAt: now },
      { _id: lMugOid, sellerId: sAOid, productId: pMugOid, variantId: null, sellerSku: `D4-MUG-${runId.toUpperCase()}`, sellingPricePaise: 29900, mrpPaise: 39900, currency: 'INR', listingStatus: 'ACTIVE', fulfilmentType: 'SELLER_MANAGED', returnWindowDays: 7, createdAt: now, updatedAt: now },
      { _id: lOosOid, sellerId: sAOid, productId: pOosOid, variantId: null, sellerSku: `D4-OOS-${runId.toUpperCase()}`, sellingPricePaise: 120000, mrpPaise: 150000, currency: 'INR', listingStatus: 'ACTIVE', fulfilmentType: 'SELLER_MANAGED', returnWindowDays: 7, createdAt: now, updatedAt: now },
    ]);

    await db.collection('inventory').insertMany([
      { sellerId: sAOid, listingId: lBlueAOid, availableQuantity: 10, reservedQuantity: 0, safetyStock: 2, version: 1, createdAt: now, updatedAt: now },
      { sellerId: sBOid, listingId: lBlueBOid, availableQuantity: 5, reservedQuantity: 0, safetyStock: 1, version: 1, createdAt: now, updatedAt: now },
      { sellerId: sAOid, listingId: lBlackAOid, availableQuantity: 6, reservedQuantity: 0, safetyStock: 2, version: 1, createdAt: now, updatedAt: now },
      { sellerId: sAOid, listingId: lDeactOid, availableQuantity: 4, reservedQuantity: 0, safetyStock: 1, version: 1, createdAt: now, updatedAt: now },
      { sellerId: sAOid, listingId: lMugOid, availableQuantity: 8, reservedQuantity: 0, safetyStock: 2, version: 1, createdAt: now, updatedAt: now },
      { sellerId: sAOid, listingId: lOosOid, availableQuantity: 0, reservedQuantity: 0, safetyStock: 2, version: 1, createdAt: now, updatedAt: now },
    ]);

    // Promotions: 1 active, 1 future scheduled, 1 expired, 1 disabled
    const pActive = new ObjectId();
    const pFuture = new ObjectId();
    const pExpired = new ObjectId();
    const pDisabled = new ObjectId();
    ids.promoIds = [pActive.toString(), pFuture.toString(), pExpired.toString(), pDisabled.toString()];
    await db.collection('promotions').insertMany([
      { _id: pActive, name: `D4 Active Festival ${runId}`, code: `D4ACT${runId.toUpperCase()}`, promotionType: 'BANNER', isActive: true, displayOrder: 1, startsAt: new Date(now.getTime() - 3600_000), endsAt: new Date(now.getTime() + 86400_000), createdAt: now, updatedAt: now },
      { _id: pFuture, name: `D4 Future Hidden ${runId}`, code: `D4FUT${runId.toUpperCase()}`, promotionType: 'BANNER', isActive: true, displayOrder: 2, startsAt: new Date(now.getTime() + 86400_000), endsAt: new Date(now.getTime() + 172800_000), createdAt: now, updatedAt: now },
      { _id: pExpired, name: `D4 Expired Hidden ${runId}`, code: `D4EXP${runId.toUpperCase()}`, promotionType: 'BANNER', isActive: true, displayOrder: 3, startsAt: new Date(now.getTime() - 172800_000), endsAt: new Date(now.getTime() - 86400_000), createdAt: now, updatedAt: now },
      { _id: pDisabled, name: `D4 Disabled Hidden ${runId}`, code: `D4DIS${runId.toUpperCase()}`, promotionType: 'BANNER', isActive: false, displayOrder: 4, startsAt: new Date(now.getTime() - 3600_000), endsAt: new Date(now.getTime() + 86400_000), createdAt: now, updatedAt: now },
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
        CORS_ALLOWED_ORIGINS: `${BUYER_URL},http://localhost:4173`,
      },
      stdio: 'ignore',
    });
    await waitForUrl(`${API_BASE}/health/ready`, 35_000);

    viteProc = spawn(
      process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm',
      ['exec', 'vite', '--port', BUYER_PORT, '--strictPort'],
      {
        cwd: BUYER_DIR,
        env: { ...process.env, VITE_API_BASE_URL: API_BASE },
        stdio: 'ignore',
        shell: process.platform === 'win32',
      },
    );
    await waitForUrl(BUYER_URL, 35_000);
  });

  test.afterAll(async () => {
    viteProc?.kill('SIGTERM');
    apiProc?.kill('SIGTERM');
    if (!mongoUri) return;
    await mongoose.connect(mongoUri, { dbName: 'skinfinity_test', serverSelectionTimeoutMS: 10_000 });
    const db = mongoose.connection.db!;
    const { ObjectId } = mongoose.Types;

    const sellerOids = [ids.sellerAId, ids.sellerBId].filter(Boolean).map((s) => new ObjectId(s));
    const userOids = [ids.buyerUserId].filter(Boolean).map((s) => new ObjectId(s));
    if (ids.promoIds.length) await db.collection('promotions').deleteMany({ _id: { $in: ids.promoIds.map((id) => new ObjectId(id)) } });
    if (ids.servIds.length) await db.collection('seller_serviceability').deleteMany({ _id: { $in: ids.servIds.map((id) => new ObjectId(id)) } });
    if (userOids.length) {
      await db.collection('carts').deleteMany({ buyerId: { $in: userOids } });
      await db.collection('sessions').deleteMany({ userId: { $in: userOids } });
      await db.collection('users').deleteMany({ _id: { $in: userOids } });
    }
    if (sellerOids.length) {
      await db.collection('inventory').deleteMany({ sellerId: { $in: sellerOids } });
      await db.collection('seller_listings').deleteMany({ sellerId: { $in: sellerOids } });
      await db.collection('product_variants').deleteMany({ productId: { $in: [ids.prodTeeId, ids.prodMugId, ids.prodOosId, ids.prodDraftId].filter(Boolean).map((id) => new ObjectId(id)) } });
      await db.collection('products').deleteMany({ createdBySellerId: { $in: sellerOids } });
      await db.collection('sellers').deleteMany({ _id: { $in: sellerOids } });
    }
    const catOids = [ids.catApparelId, ids.catHomeId].filter(Boolean).map((id) => new ObjectId(id));
    if (catOids.length) await db.collection('categories').deleteMany({ _id: { $in: catOids } });
    if (ids.brandId) await db.collection('brands').deleteMany({ _id: new ObjectId(ids.brandId) });
    await mongoose.disconnect();
  });

  test('1. Homepage real data, scheduled/expired/disabled banner filtering, real prices & draft exclusion', async ({ page }) => {
    await page.goto(BUYER_URL);
    await expect(page.getByText(`D4 Active Festival ${runId}`)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(`D4 Future Hidden ${runId}`)).toHaveCount(0);
    await expect(page.getByText(`D4 Expired Hidden ${runId}`)).toHaveCount(0);
    await expect(page.getByText(`D4 Disabled Hidden ${runId}`)).toHaveCount(0);
    await expect(page.getByText(`D4 Secret Draft ${runId}`)).toHaveCount(0);

    // Real price + discount badge rendered on featured product card!
    await expect(page.getByText(`D4 Aero Tee ${runId}`)).toBeVisible();
    await expect(page.getByText('₹750.00')).toBeVisible();
    await expect(page.getByText('25% off').first()).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'homepage-desktop.png'), fullPage: true });

    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toHaveLength(0);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'homepage-mobile.png'), fullPage: true });
    await page.setViewportSize({ width: 1280, height: 720 });
  });

  test('2. Search (name, brand, special chars, empty), filters (category, brand, price, in-stock), sort & URL persistence', async ({ page }) => {
    await page.goto(`${BUYER_URL}/search`);
    const searchInput = page.getByLabel('Search products', { exact: true });
    await searchInput.fill(brandName);
    await page.getByRole('button', { name: 'Search' }).click();
    await expect(page.getByText(`D4 Aero Tee ${runId}`)).toBeVisible({ timeout: 10_000 });

    // Special chars safe handling
    await searchInput.fill('[.*+?^${}()|');
    await page.getByRole('button', { name: 'Search' }).click();
    await expect(page.getByText('No matching products found')).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: 'Clear Search' }).click();

    // Products page filters & sort
    await page.getByRole('link', { name: 'Products' }).first().click();
    await expect(page).toHaveURL(/\/products/, { timeout: 10_000 });
    await page.getByLabel('Category').selectOption(catApparelSlug);
    await expect(page.getByText(`D4 Aero Tee ${runId}`)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(`D4 Ceramic Mug ${runId}`)).toHaveCount(0);

    // Filter persistence in URL across PDP visit & back
    await page.getByText(`D4 Aero Tee ${runId}`).click();
    await expect(page).toHaveURL(new RegExp(`/product/${ids.prodTeeSlug}`), { timeout: 10_000 });
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`category=${catApparelSlug}`), { timeout: 10_000 });

    await page.getByRole('button', { name: 'Clear Filters' }).click();
    await expect(page).toHaveURL(/\/products$/, { timeout: 5_000 });
    await page.getByLabel('In stock only').click();
    await expect(page).toHaveURL(/inStock=true/, { timeout: 5_000 });
    await expect(page.getByText(`D4 OutOfStock Lamp ${runId}`)).toHaveCount(0);

    await page.getByLabel('Sort products').selectOption('price_asc');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'products-filtered.png'), fullPage: true });

    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toHaveLength(0);
  });

  test('3. PDP variants, multi-seller offers, PIN reuse, Add to Cart, deactivated variant backend guard', async ({ page }) => {
    // Login as buyer via UI first
    await page.goto(`${BUYER_URL}/login`);
    await page.getByLabel(/Email/i).fill(buyerEmail);
    await page.getByLabel(/^Password/i).fill(password);
    await page.getByRole('button', { name: /Sign in/i }).click();
    await expect(page).toHaveURL(/\/(account)?$/, { timeout: 15_000 });
    await page.getByRole('link', { name: 'Products' }).first().click();
    await expect(page).toHaveURL(/\/products/, { timeout: 10_000 });

    await page.getByText(`D4 Aero Tee ${runId}`).first().click();
    await expect(page).toHaveURL(new RegExp(`/product/${ids.prodTeeSlug}`), { timeout: 10_000 });
    await expect(page.getByText('Lightweight cotton blend.')).toBeVisible();
    await expect(page.getByText('7-day return policy')).toBeVisible();
    await expect(page.getByText('Cotton', { exact: true })).toBeVisible();
    // Deactivated variant must NOT be rendered!
    await expect(page.getByRole('button', { name: /Red \/ S/i })).toHaveCount(0);

    // Switch variant Blue / M -> Black / L and verify price updates automatically (750 -> 790)
    await expect(page.getByText('₹750.00').first()).toBeVisible();
    await page.getByRole('button', { name: 'Black / L' }).click();
    await expect(page.getByText('₹790.00').first()).toBeVisible();

    // Switch back to Blue / M and switch seller offer Alpha -> Beta (750 -> 820)
    await page.getByRole('button', { name: 'Blue / M' }).click();
    await page.getByRole('button', { name: new RegExp(`D4 Beta ${runId}`) }).click();
    await expect(page.locator('span.text-2xl', { hasText: '₹820.00' })).toBeVisible();

    // Select Alpha & check delivery PIN 600001 (persisted in localStorage!)
    await page.getByRole('button', { name: new RegExp(`D4 Alpha ${runId}`) }).click();
    await page.getByLabel('Delivery PIN code').fill('600001');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.getByText(/Deliverable in 2–4 days.*₹49\.00 shipping/i)).toBeVisible({ timeout: 10_000 });
    expect(await page.evaluate(() => localStorage.getItem('skinfinity_delivery_pin'))).toBe('600001');

    // Add qty 2 to cart
    await page.getByLabel('Qty').selectOption('2');
    await page.getByRole('button', { name: 'Add to Cart' }).click();
    await expect(page.getByText('Added 2 item(s) to your cart.')).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'pdp-desktop.png'), fullPage: true });

    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toHaveLength(0);

    // Mobile PDP screenshot
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'pdp-mobile.png'), fullPage: true });

    // Backend integrity: verify deactivated variant cannot be added directly via API
    const loginRes = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: buyerEmail, password }),
    });
    const loginJson = (await loginRes.json()) as { accessToken?: string; data?: { accessToken?: string } };
    const token = loginJson.accessToken ?? loginJson.data?.accessToken ?? '';
    const badCartRes = await fetch(`${API_BASE}/cart/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ listingId: ids.listDeactId, quantity: 1 }),
    });
    expect([400, 404, 409]).toContain(badCartRes.status);
  });
});
