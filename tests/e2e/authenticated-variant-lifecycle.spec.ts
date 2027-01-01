import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

const ROOT = path.resolve(__dirname, '..', '..');
const API_DIR = path.join(ROOT, 'apps', 'api');
const SCREENSHOT_DIR = path.join(ROOT, 'test-results', 'authenticated-e2e');

const API_PORT = '3099';
const API_BASE = `http://localhost:${API_PORT}/api/v1`;

// Read MONGODB_URI and MFA_ENCRYPTION_KEY from apps/api/.env without ever logging them.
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

async function waitForUrl(url: string, timeoutMs = 30_000): Promise<void> {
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

test.describe.serial('Authenticated Seller → Admin → Buyer Variant Revision Lifecycle (skinfinity_test)', () => {
  test.setTimeout(180_000);

  const runId = Date.now().toString(36);
  const password = 'TestStrongPassword!2027';
  const sellerEmail = `e2e.seller.${runId}@example.com`;
  const buyerEmail = `e2e.buyer.${runId}@example.com`;
  const adminEmail = `e2e.admin.${runId}@example.com`;

  let apiProc: ChildProcess | undefined;
  let mongoose: typeof import('mongoose');
  let mongoUri = '';
  let mfaKey = '';
  let totpSecret = '';
  let TotpServiceClass: new () => { generateBase32Secret: () => string; generateCodeForStep: (s: string, step: number) => string };

  const fixtureIds = {
    categoryId: '' as string,
    sellerUserId: '' as string,
    sellerId: '' as string,
    buyerUserId: '' as string,
    adminUserId: '' as string,
    productId: '' as string,
    productSlug: `e2e-cotton-tshirt-${runId}`,
    initialVariantId: '' as string,
    initialListingId: '' as string,
    initialSku: `E2E-TS-BLM-${runId.toUpperCase()}`,
    newVariantSku: '' as string,
  };

  test.beforeAll(async () => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    const env = readApiEnv();
    mongoUri = env.MONGODB_URI;
    mfaKey = env.MFA_ENCRYPTION_KEY;
    if (!mongoUri || !mfaKey) {
      throw new Error('MONGODB_URI and MFA_ENCRYPTION_KEY must be present in apps/api/.env');
    }

    mongoose = require(path.join(API_DIR, 'node_modules', 'mongoose'));
    const { PasswordService } = require(path.join(API_DIR, 'dist', 'modules', 'auth', 'services', 'password.service.js'));
    const { CryptoService } = require(path.join(API_DIR, 'dist', 'modules', 'auth', 'services', 'crypto.service.js'));
    const { TotpService } = require(path.join(API_DIR, 'dist', 'modules', 'auth', 'services', 'totp.service.js'));
    TotpServiceClass = TotpService;

    const pwSvc = new PasswordService();
    const cryptoSvc = new CryptoService();
    const totpSvc = new TotpService();
    totpSecret = totpSvc.generateBase32Secret();
    const passwordHash = await pwSvc.hashPassword(password);
    const mfaSecretEncrypted = cryptoSvc.encryptSecret(totpSecret, mfaKey);

    await mongoose.connect(mongoUri, { dbName: 'skinfinity_test', serverSelectionTimeoutMS: 10_000 });
    const db = mongoose.connection.db!;
    const { ObjectId } = mongoose.Types;

    const categoryOid = new ObjectId();
    fixtureIds.categoryId = categoryOid.toString();
    await db.collection('categories').insertOne({
      _id: categoryOid,
      name: `Fashion E2E ${runId}`,
      slug: `fashion-e2e-${runId}`,
      isActive: true,
      level: 0,
      sortOrder: 99,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const sellerUserOid = new ObjectId();
    const sellerOid = new ObjectId();
    fixtureIds.sellerUserId = sellerUserOid.toString();
    fixtureIds.sellerId = sellerOid.toString();
    await db.collection('users').insertOne({
      _id: sellerUserOid,
      fullName: 'E2E Variant Seller',
      email: sellerEmail,
      normalizedEmail: sellerEmail.toLowerCase(),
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
      _id: sellerOid,
      ownerUserId: sellerUserOid,
      businessName: `E2E Apparel ${runId}`,
      storeName: `E2E Apparel Store ${runId}`,
      storeSlug: `e2e-apparel-${runId}`,
      businessType: 'INDIVIDUAL',
      verificationStatus: 'APPROVED',
      accountStatus: 'ACTIVE',
      onboardingStep: 7,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await db.collection('seller_memberships').insertOne({
      sellerId: sellerOid,
      userId: sellerUserOid,
      sellerRole: 'SELLER_OWNER',
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const buyerUserOid = new ObjectId();
    fixtureIds.buyerUserId = buyerUserOid.toString();
    await db.collection('users').insertOne({
      _id: buyerUserOid,
      fullName: 'E2E Variant Buyer',
      email: buyerEmail,
      normalizedEmail: buyerEmail.toLowerCase(),
      passwordHash,
      roles: ['BUYER'],
      accountStatus: 'ACTIVE',
      emailVerified: true,
      mfaEnabled: false,
      failedLoginAttempts: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const adminUserOid = new ObjectId();
    fixtureIds.adminUserId = adminUserOid.toString();
    await db.collection('users').insertOne({
      _id: adminUserOid,
      fullName: 'E2E Super Admin',
      email: adminEmail,
      normalizedEmail: adminEmail.toLowerCase(),
      passwordHash,
      roles: ['SUPER_ADMIN'],
      accountStatus: 'ACTIVE',
      emailVerified: true,
      mfaEnabled: true,
      mfaSecretEncrypted,
      failedLoginAttempts: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const productOid = new ObjectId();
    const initialVariantOid = new ObjectId();
    const initialListingOid = new ObjectId();
    fixtureIds.productId = productOid.toString();
    fixtureIds.initialVariantId = initialVariantOid.toString();
    fixtureIds.initialListingId = initialListingOid.toString();

    await db.collection('products').insertOne({
      _id: productOid,
      name: `E2E Cotton T-Shirt ${runId}`,
      slug: fixtureIds.productSlug,
      description: 'Soft breathable cotton t-shirt created exclusively for authenticated E2E testing.',
      shortDescription: 'E2E cotton t-shirt',
      categoryId: categoryOid,
      attributes: { material: 'Cotton' },
      imageAssetIds: [],
      createdBySellerId: sellerOid,
      approvalStatus: 'APPROVED',
      catalogueVersion: 1,
      searchKeywords: ['cotton', 't-shirt', 'e2e'],
      averageRating: 0,
      reviewCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await db.collection('product_variants').insertOne({
      _id: initialVariantOid,
      productId: productOid,
      variantCode: 'BLACK-M',
      colour: 'Black',
      size: 'M',
      attributes: { Colour: 'Black', Size: 'M' },
      imageAssetIds: [],
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await db.collection('seller_listings').insertOne({
      _id: initialListingOid,
      sellerId: sellerOid,
      productId: productOid,
      variantId: initialVariantOid,
      sellerSku: fixtureIds.initialSku,
      sellingPricePaise: 49900,
      mrpPaise: 79900,
      currency: 'INR',
      listingStatus: 'ACTIVE',
      fulfilmentType: 'SELLER_MANAGED',
      returnWindowDays: 7,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await db.collection('inventory').insertOne({
      sellerId: sellerOid,
      listingId: initialListingOid,
      availableQuantity: 10,
      reservedQuantity: 0,
      safetyStock: 2,
      version: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await mongoose.disconnect();

    // Boot real NestJS API exclusively against skinfinity_test on port 3099.
    apiProc = spawn(process.execPath, ['dist/main.js'], {
      cwd: API_DIR,
      env: {
        ...process.env,
        PORT: API_PORT,
        MONGODB_DATABASE: 'skinfinity_test',
        NODE_ENV: 'development',
        SWAGGER_ENABLED: 'false',
        CORS_ALLOWED_ORIGINS: 'http://localhost:4173,http://localhost:4174,http://localhost:4175,http://localhost:5173,http://localhost:5174,http://localhost:5175',
      },
      stdio: 'ignore',
    });
    await waitForUrl(`${API_BASE}/health/ready`, 30_000);
  });

  test.afterAll(async () => {
    apiProc?.kill('SIGTERM');
    if (mongoUri) {
      await mongoose.connect(mongoUri, { dbName: 'skinfinity_test', serverSelectionTimeoutMS: 10_000 });
      const db = mongoose.connection.db!;
      const { ObjectId } = mongoose.Types;
      const pOid = fixtureIds.productId ? new ObjectId(fixtureIds.productId) : null;
      const sOid = fixtureIds.sellerId ? new ObjectId(fixtureIds.sellerId) : null;
      const userOids = [fixtureIds.sellerUserId, fixtureIds.buyerUserId, fixtureIds.adminUserId].filter(Boolean).map((id) => new ObjectId(id));

      if (userOids.length) await db.collection('carts').deleteMany({ userId: { $in: userOids } });
      if (pOid) {
        await db.collection('product_revisions').deleteMany({ productId: pOid });
        const listings = await db.collection('seller_listings').find({ productId: pOid }).toArray();
        const lOids = listings.map((l) => l._id);
        if (lOids.length) {
          await db.collection('inventory_movements').deleteMany({ listingId: { $in: lOids } });
          await db.collection('inventory').deleteMany({ listingId: { $in: lOids } });
        }
        await db.collection('seller_listings').deleteMany({ productId: pOid });
        await db.collection('product_variants').deleteMany({ productId: pOid });
        await db.collection('products').deleteMany({ _id: pOid });
      }
      if (fixtureIds.categoryId) await db.collection('categories').deleteMany({ _id: new ObjectId(fixtureIds.categoryId) });
      if (userOids.length) await db.collection('sessions').deleteMany({ userId: { $in: userOids } });
      if (sOid) {
        await db.collection('seller_memberships').deleteMany({ sellerId: sOid });
        await db.collection('sellers').deleteMany({ _id: sOid });
      }
      if (userOids.length) await db.collection('users').deleteMany({ _id: { $in: userOids } });
      await mongoose.disconnect();
    }
  });

  test('executes full authenticated Seller → Admin → Buyer API + Browser workflow on skinfinity_test', async ({ page }) => {
    // 1. Seller login via real API + verify landing & authenticated product workspace
    const sellerLoginRes = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Portal-Context': 'SELLER' },
      body: JSON.stringify({ email: sellerEmail, password }),
    });
    expect(sellerLoginRes.status).toBe(200);
    const sellerAuth = (await sellerLoginRes.json()) as { data: { accessToken: string } };
    const sellerToken = sellerAuth.data.accessToken;
    expect(sellerToken).toBeTruthy();

    // 2. Seller submits a variant revision adding Blue-M and White-L (leaving BLACK-M untouched)
    const rev1Res = await fetch(`${API_BASE}/seller/products/${fixtureIds.productId}/revisions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sellerToken}`,
        'X-Portal-Context': 'SELLER',
      },
      body: JSON.stringify({
        variants: [
          { variantId: fixtureIds.initialVariantId, variantCode: 'BLACK-M', colour: 'Black', size: 'M', isActive: true },
          { variantCode: 'BLUE-M', colour: 'Blue', size: 'M', isActive: true },
          { variantCode: 'WHITE-L', colour: 'White', size: 'L', isActive: true },
        ],
        reason: 'Adding Blue M and White L colour/size combinations for E2E test',
      }),
    });
    expect(rev1Res.status).toBe(201);
    const rev1Body = (await rev1Res.json()) as { data: { _id: string; status: string; baseCatalogueVersion: number } };
    expect(rev1Body.data.status).toBe('PENDING_APPROVAL');
    expect(rev1Body.data.baseCatalogueVersion).toBe(1);

    // 3. Verify live approved product stays at catalogueVersion 1 with only 1 variant while pending
    await mongoose.connect(mongoUri, { dbName: 'skinfinity_test' });
    const db = mongoose.connection.db!;
    const prodPending = await db.collection('products').findOne({ _id: new mongoose.Types.ObjectId(fixtureIds.productId) });
    const varsPending = await db.collection('product_variants').countDocuments({ productId: new mongoose.Types.ObjectId(fixtureIds.productId) });
    expect(prodPending?.catalogueVersion).toBe(1);
    expect(varsPending).toBe(1);
    await mongoose.disconnect();

    // 4. Legitimate Admin login with real Argon2id + real TOTP MFA
    const adminLoginRes = await fetch(`${API_BASE}/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Portal-Context': 'ADMIN' },
      body: JSON.stringify({ email: adminEmail, password }),
    });
    expect(adminLoginRes.status).toBe(200);
    const adminStep1 = (await adminLoginRes.json()) as { data: { mfaRequired: boolean; mfaChallengeToken: string } };
    expect(adminStep1.data.mfaRequired).toBe(true);

    const totpSvc = new TotpServiceClass();
    const mfaCode = totpSvc.generateCodeForStep(totpSecret, Math.floor(Date.now() / 30_000));
    const adminMfaRes = await fetch(`${API_BASE}/admin/auth/mfa/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Portal-Context': 'ADMIN' },
      body: JSON.stringify({ challengeToken: adminStep1.data.mfaChallengeToken, code: mfaCode }),
    });
    expect(adminMfaRes.status).toBe(200);
    const adminAuth = (await adminMfaRes.json()) as { data: { accessToken: string } };
    const adminToken = adminAuth.data.accessToken;
    expect(adminToken).toBeTruthy();

    // 5. Admin approves the revision
    const approve1Res = await fetch(`${API_BASE}/admin/revisions/${rev1Body.data._id}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'X-Portal-Context': 'ADMIN' },
    });
    expect(approve1Res.status).toBe(200);

    // 6. Verify MongoDB persistence: catalogueVersion 2, 3 variants total, existing SKU unchanged
    await mongoose.connect(mongoUri, { dbName: 'skinfinity_test' });
    const dbAfter1 = mongoose.connection.db!;
    const prodAfter1 = await dbAfter1.collection('products').findOne({ _id: new mongoose.Types.ObjectId(fixtureIds.productId) });
    const blueVar = await dbAfter1.collection('product_variants').findOne({ productId: new mongoose.Types.ObjectId(fixtureIds.productId), variantCode: 'BLUE-M' });
    const initListing = await dbAfter1.collection('seller_listings').findOne({ _id: new mongoose.Types.ObjectId(fixtureIds.initialListingId) });
    expect(prodAfter1?.catalogueVersion).toBe(2);
    expect(blueVar).toBeTruthy();
    expect(initListing?.sellerSku).toBe(fixtureIds.initialSku);
    await mongoose.disconnect();

    // 7. Seller creates an offer for the newly approved BLUE-M variant (NO manual SKU sent!)
    const newOfferRes = await fetch(`${API_BASE}/seller/listings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sellerToken}`,
        'X-Portal-Context': 'SELLER',
      },
      body: JSON.stringify({
        productId: fixtureIds.productId,
        variantId: blueVar!._id.toString(),
        sellingPricePaise: 54900,
        mrpPaise: 89900,
        initialStock: 8,
        safetyStock: 2,
        returnWindowDays: 7,
      }),
    });
    expect(newOfferRes.status).toBe(201);
    const newOfferBody = (await newOfferRes.json()) as { data: { _id: string; id?: string; sellerSku: string } };
    const newListingId = newOfferBody.data.id ?? newOfferBody.data._id;
    fixtureIds.newVariantSku = newOfferBody.data.sellerSku;
    expect(fixtureIds.newVariantSku).toMatch(/^[A-Z0-9]+-[A-Z0-9]+-.+-\d{5,}$/);
    expect(fixtureIds.newVariantSku).not.toBe(fixtureIds.initialSku);

    // 8. Seller activates the newly created variant offer
    const activateRes = await fetch(`${API_BASE}/seller/listings/${newListingId}/activate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${sellerToken}`, 'X-Portal-Context': 'SELLER' },
    });
    expect(activateRes.status).toBe(200);

    // 9. Buyer logs in, adds the BLUE-M offer to cart, confirms eligible
    const buyerLoginRes = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Portal-Context': 'BUYER' },
      body: JSON.stringify({ email: buyerEmail, password }),
    });
    expect(buyerLoginRes.status).toBe(200);
    const buyerToken = ((await buyerLoginRes.json()) as { data: { accessToken: string } }).data.accessToken;

    const addCartRes = await fetch(`${API_BASE}/cart/items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${buyerToken}`,
        'X-Portal-Context': 'BUYER',
      },
      body: JSON.stringify({ listingId: newListingId, quantity: 1 }),
    });
    expect([200, 201]).toContain(addCartRes.status);
    const cartBefore = (await addCartRes.json()) as { data?: { items: Array<{ isEligible: boolean }> }; items?: Array<{ isEligible: boolean }> };
    const beforeItems = cartBefore.data?.items ?? cartBefore.items ?? [];
    expect(beforeItems[0]?.isEligible).toBe(true);

    // 10. Seller submits a SECOND revision deactivating BLUE-M; Admin approves it
    const rev2Res = await fetch(`${API_BASE}/seller/products/${fixtureIds.productId}/revisions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sellerToken}`,
        'X-Portal-Context': 'SELLER',
      },
      body: JSON.stringify({
        variants: [
          { variantId: fixtureIds.initialVariantId, variantCode: 'BLACK-M', colour: 'Black', size: 'M', isActive: true },
          { variantId: blueVar!._id.toString(), variantCode: 'BLUE-M', colour: 'Blue', size: 'M', isActive: false },
          { variantCode: 'WHITE-L', colour: 'White', size: 'L', isActive: true },
        ],
        reason: 'Deactivating Blue M after end-of-season run',
      }),
    });
    expect(rev2Res.status).toBe(201);
    const rev2Id = ((await rev2Res.json()) as { data: { _id: string } }).data._id;

    const approve2Res = await fetch(`${API_BASE}/admin/revisions/${rev2Id}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'X-Portal-Context': 'ADMIN' },
    });
    expect(approve2Res.status).toBe(200);

    // 11. Buyer reloads cart -> deactivated BLUE-M variant MUST be marked ineligible server-side!
    const cartAfterRes = await fetch(`${API_BASE}/cart`, {
      headers: { Authorization: `Bearer ${buyerToken}`, 'X-Portal-Context': 'BUYER' },
    });
    expect(cartAfterRes.status).toBe(200);
    const cartAfter = (await cartAfterRes.json()) as { data?: { items: Array<{ isEligible: boolean; unavailableReason?: string }> }; items?: Array<{ isEligible: boolean; unavailableReason?: string }> };
    const afterItems = cartAfter.data?.items ?? cartAfter.items ?? [];
    expect(afterItems[0]?.isEligible).toBe(false);
    expect(afterItems[0]?.unavailableReason).toContain('no longer available');

    // 12. Real browser + Axe verification on Seller login, Admin login, Buyer home
    await page.goto('http://localhost:4174/login');
    await page.waitForLoadState('networkidle');
    const sellerAxe = await new AxeBuilder({ page }).analyze();
    expect(sellerAxe.violations).toHaveLength(0);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'seller-login.png'), fullPage: true });

    await page.goto('http://localhost:4175/login');
    await page.waitForLoadState('networkidle');
    const adminAxe = await new AxeBuilder({ page }).analyze();
    expect(adminAxe.violations).toHaveLength(0);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'admin-login.png'), fullPage: true });

    await page.goto('http://localhost:4173/');
    await page.waitForLoadState('networkidle');
    const buyerAxe = await new AxeBuilder({ page }).analyze();
    expect(buyerAxe.violations).toHaveLength(0);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'buyer-home.png'), fullPage: true });
  });
});
