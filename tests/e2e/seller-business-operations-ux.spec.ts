import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

const ROOT = path.resolve(__dirname, '..', '..');
const API_DIR = path.join(ROOT, 'apps', 'api');
const SELLER_DIR = path.join(ROOT, 'apps', 'seller');
const SCREENSHOT_DIR = path.join(ROOT, 'test-results', 'seller-d3-ux');

const API_PORT = '3099';
const API_BASE = `http://localhost:${API_PORT}/api/v1`;
const SELLER_PORT = '5185';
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

test.describe.serial('D3 Real Browser Seller Business Operations UX (skinfinity_test)', () => {
  test.setTimeout(180_000);

  const runId = Date.now().toString(36);
  const password = 'TestStrongPassword!2027';
  const sellerAEmail = `d3.a.${runId}@example.com`;
  const sellerBEmail = `d3.b.${runId}@example.com`;
  const buyerEmail = `d3.buyer.${runId}@example.com`;

  let apiProc: ChildProcess | undefined;
  let viteProc: ChildProcess | undefined;
  let mongoose: typeof import('mongoose');
  let mongoUri = '';

  const ids = {
    categoryId: '',
    buyerUserId: '',
    sellerAUserId: '',
    sellerAId: '',
    sellerBUserId: '',
    sellerBId: '',
    productAId: '',
    productARef: `PRD-D3A${runId.toUpperCase()}`,
    productASku: `D3A-SHIRT-${runId.toUpperCase()}`,
    productAOosSku: `D3A-OOS-${runId.toUpperCase()}`,
    productBSku: `D3B-SEC-${runId.toUpperCase()}`,
    invAId: '',
    invAOosId: '',
    invBId: '',
    listingAId: '',
    listingAOosId: '',
    orderId: '',
    sellerOrderAId: '',
    sellerOrderANumber: `SO-D3A-${runId.toUpperCase()}`,
    sellerOrderBId: '',
    returnId: '',
    returnNumber: `RET-D3-${runId.toUpperCase()}`,
    settlementId: '',
    settlementRef: `STL-D3-${runId.toUpperCase()}`,
    createdShipmentId: '',
    createdTicketId: '',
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

    const catOid = new ObjectId();
    const buyerOid = new ObjectId();
    const aUserOid = new ObjectId();
    const aSellerOid = new ObjectId();
    const bUserOid = new ObjectId();
    const bSellerOid = new ObjectId();

    ids.categoryId = catOid.toString();
    ids.buyerUserId = buyerOid.toString();
    ids.sellerAUserId = aUserOid.toString();
    ids.sellerAId = aSellerOid.toString();
    ids.sellerBUserId = bUserOid.toString();
    ids.sellerBId = bSellerOid.toString();

    await db.collection('categories').insertOne({
      _id: catOid, name: `D3 Ops ${runId}`, slug: `d3-ops-${runId}`, isActive: true, level: 0, sortOrder: 99, createdAt: now, updatedAt: now,
    });

    await db.collection('users').insertMany([
      { _id: buyerOid, fullName: 'D3 Buyer', email: buyerEmail, normalizedEmail: buyerEmail, passwordHash, roles: ['BUYER'], accountStatus: 'ACTIVE', emailVerified: true, mfaEnabled: false, failedLoginAttempts: 0, createdAt: now, updatedAt: now },
      { _id: aUserOid, fullName: 'D3 Seller A', email: sellerAEmail, normalizedEmail: sellerAEmail, passwordHash, roles: ['SELLER_OWNER'], accountStatus: 'ACTIVE', emailVerified: true, mfaEnabled: false, failedLoginAttempts: 0, createdAt: now, updatedAt: now },
      { _id: bUserOid, fullName: 'D3 Seller B', email: sellerBEmail, normalizedEmail: sellerBEmail, passwordHash, roles: ['SELLER_OWNER'], accountStatus: 'ACTIVE', emailVerified: true, mfaEnabled: false, failedLoginAttempts: 0, createdAt: now, updatedAt: now },
    ]);

    await db.collection('sellers').insertMany([
      { _id: aSellerOid, ownerUserId: aUserOid, businessName: `D3 Store A ${runId}`, storeName: `D3 Store A ${runId}`, storeSlug: `d3-store-a-${runId}`, businessType: 'INDIVIDUAL', verificationStatus: 'APPROVED', accountStatus: 'ACTIVE', onboardingStep: 7, createdAt: now, updatedAt: now },
      { _id: bSellerOid, ownerUserId: bUserOid, businessName: `D3 Store B ${runId}`, storeName: `D3 Store B ${runId}`, storeSlug: `d3-store-b-${runId}`, businessType: 'INDIVIDUAL', verificationStatus: 'APPROVED', accountStatus: 'ACTIVE', onboardingStep: 7, createdAt: now, updatedAt: now },
    ]);

    await db.collection('seller_memberships').insertMany([
      { sellerId: aSellerOid, userId: aUserOid, sellerRole: 'SELLER_OWNER', permissionCodes: ['order.read', 'order.manage', 'product.read', 'product.manage', 'finance.read'], status: 'ACTIVE', createdAt: now, updatedAt: now },
      { sellerId: bSellerOid, userId: bUserOid, sellerRole: 'SELLER_OWNER', permissionCodes: ['order.read', 'order.manage', 'product.read', 'product.manage', 'finance.read'], status: 'ACTIVE', createdAt: now, updatedAt: now },
    ]);

    // Products & Listings
    const prodAOid = new ObjectId();
    const prodAOosOid = new ObjectId();
    const prodBOid = new ObjectId();
    const listAOid = new ObjectId();
    const listAOosOid = new ObjectId();
    const listBOid = new ObjectId();
    const invAOid = new ObjectId();
    const invAOosOid = new ObjectId();
    const invBOid = new ObjectId();

    ids.productAId = prodAOid.toString();
    ids.listingAId = listAOid.toString();
    ids.listingAOosId = listAOosOid.toString();
    ids.invAId = invAOid.toString();
    ids.invAOosId = invAOosOid.toString();
    ids.invBId = invBOid.toString();

    await db.collection('products').insertMany([
      { _id: prodAOid, name: `D3 Linen Shirt ${runId}`, slug: `d3-linen-${runId}`, referenceCode: ids.productARef, description: 'Breathable linen shirt.', categoryId: catOid, attributes: {}, imageAssetIds: [], createdBySellerId: aSellerOid, approvalStatus: 'APPROVED', createdAt: now, updatedAt: now },
      { _id: prodAOosOid, name: `D3 Soldout Mug ${runId}`, slug: `d3-mug-${runId}`, description: 'Out of stock test item.', categoryId: catOid, attributes: {}, imageAssetIds: [], createdBySellerId: aSellerOid, approvalStatus: 'APPROVED', createdAt: now, updatedAt: now },
      { _id: prodBOid, name: `D3 Secret B Item ${runId}`, slug: `d3-sec-b-${runId}`, description: 'Seller B isolated product.', categoryId: catOid, attributes: {}, imageAssetIds: [], createdBySellerId: bSellerOid, approvalStatus: 'APPROVED', createdAt: now, updatedAt: now },
    ]);

    await db.collection('seller_listings').insertMany([
      { _id: listAOid, sellerId: aSellerOid, productId: prodAOid, variantId: null, sellerSku: ids.productASku, sellingPricePaise: 50000, mrpPaise: 80000, currency: 'INR', listingStatus: 'ACTIVE', fulfilmentType: 'SELLER_MANAGED', returnWindowDays: 7, createdAt: now, updatedAt: now },
      { _id: listAOosOid, sellerId: aSellerOid, productId: prodAOosOid, variantId: null, sellerSku: ids.productAOosSku, sellingPricePaise: 25000, mrpPaise: 30000, currency: 'INR', listingStatus: 'ACTIVE', fulfilmentType: 'SELLER_MANAGED', returnWindowDays: 7, createdAt: now, updatedAt: now },
      { _id: listBOid, sellerId: bSellerOid, productId: prodBOid, variantId: null, sellerSku: ids.productBSku, sellingPricePaise: 40000, mrpPaise: 50000, currency: 'INR', listingStatus: 'ACTIVE', fulfilmentType: 'SELLER_MANAGED', returnWindowDays: 7, createdAt: now, updatedAt: now },
    ]);

    await db.collection('inventory').insertMany([
      { _id: invAOid, sellerId: aSellerOid, listingId: listAOid, availableQuantity: 10, reservedQuantity: 2, safetyStock: 5, version: 1, createdAt: now, updatedAt: now },
      { _id: invAOosOid, sellerId: aSellerOid, listingId: listAOosOid, availableQuantity: 0, reservedQuantity: 0, safetyStock: 3, version: 1, createdAt: now, updatedAt: now },
      { _id: invBOid, sellerId: bSellerOid, listingId: listBOid, availableQuantity: 8, reservedQuantity: 0, safetyStock: 2, version: 1, createdAt: now, updatedAt: now },
    ]);

    // Paid parent order + Seller A order (ACCEPTED) + Seller B order (for isolation)
    const ordOid = new ObjectId();
    const soAOid = new ObjectId();
    const soBOid = new ObjectId();
    ids.orderId = ordOid.toString();
    ids.sellerOrderAId = soAOid.toString();
    ids.sellerOrderBId = soBOid.toString();

    await db.collection('orders').insertOne({
      _id: ordOid,
      orderNumber: `ORD-D3-${runId.toUpperCase()}`,
      buyerId: buyerOid,
      currency: 'INR',
      subtotalPaise: 100000,
      discountTotalPaise: 0,
      shippingTotalPaise: 0,
      taxTotalPaise: 0,
      grandTotalPaise: 100000,
      paymentStatus: 'CAPTURED',
      orderStatus: 'CONFIRMED',
      shippingAddressSnapshot: {
        fullName: 'D3 Buyer',
        phone: '9999999999',
        line1: '123 Test Street',
        city: 'Chennai',
        state: 'TN',
        pincode: '600001',
        country: 'IN',
      },
      createdAt: now,
      updatedAt: now,
    });

    await db.collection('seller_orders').insertMany([
      {
        _id: soAOid,
        sellerOrderNumber: ids.sellerOrderANumber,
        parentOrderId: ordOid,
        buyerId: buyerOid,
        sellerId: aSellerOid,
        currency: 'INR',
        subtotalPaise: 100000,
        shippingPaise: 0,
        taxPaise: 0,
        commissionPaise: 10000,
        sellerPayablePaise: 90000,
        orderStatus: 'ACCEPTED',
        fulfilmentType: 'SELLER_MANAGED',
        itemSnapshots: [
          {
            listingId: listAOid.toString(),
            productId: prodAOid.toString(),
            sellerSku: ids.productASku,
            productTitle: `D3 Linen Shirt ${runId}`,
            quantity: 2,
            unitPricePaise: 50000,
            unitMrpPaise: 80000,
            lineSubtotalPaise: 100000,
            returnWindowDays: 7,
          },
        ],
        createdAt: now,
        updatedAt: now,
      },
      {
        _id: soBOid,
        sellerOrderNumber: `SO-D3B-${runId.toUpperCase()}`,
        parentOrderId: ordOid,
        buyerId: buyerOid,
        sellerId: bSellerOid,
        currency: 'INR',
        subtotalPaise: 40000,
        shippingPaise: 0,
        taxPaise: 0,
        commissionPaise: 4000,
        sellerPayablePaise: 36000,
        orderStatus: 'ACCEPTED',
        fulfilmentType: 'SELLER_MANAGED',
        itemSnapshots: [
          {
            listingId: listBOid.toString(),
            productId: prodBOid.toString(),
            sellerSku: ids.productBSku,
            productTitle: `D3 Secret B Item ${runId}`,
            quantity: 1,
            unitPricePaise: 40000,
            unitMrpPaise: 50000,
            lineSubtotalPaise: 40000,
            returnWindowDays: 7,
          },
        ],
        createdAt: now,
        updatedAt: now,
      },
    ]);

    // Return request for Seller A
    const retOid = new ObjectId();
    ids.returnId = retOid.toString();
    await db.collection('returns').insertOne({
      _id: retOid,
      returnNumber: ids.returnNumber,
      parentOrderId: ordOid,
      sellerOrderId: soAOid,
      buyerId: buyerOid,
      sellerId: aSellerOid,
      itemRef: listAOid.toString(),
      quantity: 1,
      approvedQuantity: 0,
      reason: 'Size did not fit properly',
      status: 'REQUESTED',
      requestedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    // Authoritative ledger & settlement records for Seller A
    const stlOid = new ObjectId();
    ids.settlementId = stlOid.toString();
    await db.collection('settlements').insertOne({
      _id: stlOid,
      settlementRef: ids.settlementRef,
      sellerId: aSellerOid,
      periodStart: new Date(now.getTime() - 7 * 86400_000),
      periodEnd: now,
      grossEligibleSalesPaise: 100000,
      commissionPaise: 10000,
      refundDeductionPaise: 0,
      netPayablePaise: 90000,
      status: 'PENDING_REVIEW',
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
        CORS_ALLOWED_ORIGINS: `${SELLER_URL},http://localhost:4174`,
      },
      stdio: 'ignore',
    });
    await waitForUrl(`${API_BASE}/health/ready`, 35_000);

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
    const sellerOids = [ids.sellerAId, ids.sellerBId].filter(Boolean).map((s) => new ObjectId(s));
    const userOids = [ids.sellerAUserId, ids.sellerBUserId, ids.buyerUserId].filter(Boolean).map((s) => new ObjectId(s));

    if (ids.createdTicketId) {
      await db.collection('support_messages').deleteMany({ ticketId: new ObjectId(ids.createdTicketId) });
      await db.collection('support_tickets').deleteMany({ _id: new ObjectId(ids.createdTicketId) });
    }
    if (sellerOids.length) {
      await db.collection('support_tickets').deleteMany({ createdByUserId: { $in: userOids } });
      await db.collection('settlements').deleteMany({ sellerId: { $in: sellerOids } });
      await db.collection('returns').deleteMany({ sellerId: { $in: sellerOids } });
      const shipments = await db.collection('shipments').find({ sellerId: { $in: sellerOids } }).toArray();
      if (shipments.length) {
        const sOids = shipments.map((s) => s._id);
        await db.collection('shipment_events').deleteMany({ shipmentId: { $in: sOids } });
        await db.collection('shipments').deleteMany({ _id: { $in: sOids } });
      }
      await db.collection('seller_orders').deleteMany({ sellerId: { $in: sellerOids } });
      if (ids.orderId) {
        await db.collection('order_status_history').deleteMany({ orderId: new ObjectId(ids.orderId) });
        await db.collection('orders').deleteMany({ _id: new ObjectId(ids.orderId) });
      }
      await db.collection('inventory_movements').deleteMany({ sellerId: { $in: sellerOids } });
      await db.collection('inventory').deleteMany({ sellerId: { $in: sellerOids } });
      await db.collection('seller_listings').deleteMany({ sellerId: { $in: sellerOids } });
      await db.collection('products').deleteMany({ createdBySellerId: { $in: sellerOids } });
      await db.collection('notifications').deleteMany({ recipientUserId: { $in: userOids } });
      await db.collection('audit_logs').deleteMany({ actorUserId: { $in: userOids } });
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

  async function loginAsSellerA(page: import('@playwright/test').Page) {
    await page.goto(`${SELLER_URL}/login`);
    await page.getByLabel('Email address').fill(sellerAEmail);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
  }

  test('1. Inventory search, filters, custom adjustments, negative guard, threshold alert dedup, history & isolation', async ({ page }) => {
    await loginAsSellerA(page);

    await page.getByRole('link', { name: 'Inventory' }).first().click();
    await expect(page).toHaveURL(/\/inventory/, { timeout: 10_000 });
    await expect(page.getByText(`D3 Linen Shirt ${runId}`)).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'inventory-desktop.png'), fullPage: true });

    // Search by name, SKU, PRD- ref
    const search = page.getByLabel('Search inventory');
    await search.fill(ids.productASku);
    await expect(page.getByText(`D3 Linen Shirt ${runId}`)).toBeVisible();
    await search.fill(ids.productARef);
    await expect(page.getByText(`D3 Linen Shirt ${runId}`)).toBeVisible();

    // Cross-seller isolation in search
    await search.fill(ids.productBSku);
    await expect(page.getByText(`D3 Secret B Item ${runId}`)).toHaveCount(0);
    await page.getByRole('button', { name: 'Clear' }).click();

    // Out-of-stock filter
    await page.getByLabel('Filter inventory by availability').selectOption('OOS');
    await expect(page.getByText(`D3 Soldout Mug ${runId}`)).toBeVisible();
    await expect(page.getByText(`D3 Linen Shirt ${runId}`)).toHaveCount(0);
    await page.getByRole('button', { name: 'Clear' }).click();

    // Custom stock adjustment (+5 -> 15) and (-3 -> 12)
    const customInput = page.getByLabel(`Custom quantity adjustment for D3 Linen Shirt ${runId}`);
    const row = page.locator('tr', { hasText: `D3 Linen Shirt ${runId}` });
    await customInput.fill('5');
    await row.getByRole('button', { name: 'Apply' }).click();
    await expect(page.getByText('Stock updated and movement recorded.')).toBeVisible({ timeout: 10_000 });
    await expect(row.getByRole('cell', { name: '15', exact: true })).toBeVisible();

    // Attempt negative stock (-99) -> rejected; reserved stock (2) untouched!
    await customInput.fill('-99');
    await row.getByRole('button', { name: 'Apply' }).click();
    await expect(page.getByText(/Insufficient available stock/i)).toBeVisible({ timeout: 10_000 });

    // Update low-stock threshold to 20 -> triggers LOW_STOCK notification
    const thInput = page.getByLabel(`Low-stock threshold for D3 Linen Shirt ${runId}`);
    await thInput.fill('20');
    await row.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Low-stock threshold updated.')).toBeVisible({ timeout: 10_000 });
    await expect(row.getByText('LOW_STOCK')).toBeVisible();

    // Adjust +1 (16 <= 20) -> notification stays deduplicated at 1 unread!
    await customInput.fill('1');
    await row.getByRole('button', { name: 'Apply' }).click();
    await expect(page.getByText('Stock updated and movement recorded.')).toBeVisible({ timeout: 10_000 });

    // Open movement history
    await row.getByRole('button', { name: 'History' }).click();
    await expect(page.getByText('Inventory Movement History')).toBeVisible();
    await expect(page.getByText('10 → 15')).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'inventory-history.png'), fullPage: true });

    // Verify MongoDB integrity & reserved stock untouched & LOW_STOCK dedup
    await mongoose.connect(mongoUri, { dbName: 'skinfinity_test' });
    const db = mongoose.connection.db!;
    const invDoc = await db.collection('inventory').findOne({ _id: new mongoose.Types.ObjectId(ids.invAId) });
    expect(invDoc?.availableQuantity).toBe(16);
    expect(invDoc?.reservedQuantity).toBe(2);
    expect(invDoc?.safetyStock).toBe(20);
    const lowStockNotifs = await db.collection('notifications').countDocuments({
      recipientUserId: new mongoose.Types.ObjectId(ids.sellerAUserId),
      notificationType: 'LOW_STOCK',
      resourceId: new mongoose.Types.ObjectId(ids.invAId),
      isRead: false,
    });
    expect(lowStockNotifs).toBe(1);
    await mongoose.disconnect();

    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toHaveLength(0);

    // Mobile viewport check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'inventory-mobile.png'), fullPage: true });
    await page.setViewportSize({ width: 1280, height: 720 });
  });

  test('2. Orders, prefilled Prepare Shipment, overshipment guard & shipment creation', async ({ page }) => {
    await loginAsSellerA(page);
    await page.getByRole('link', { name: 'Orders' }).first().click();
    await expect(page).toHaveURL(/\/orders$/, { timeout: 10_000 });
    await expect(page.getByText(ids.sellerOrderANumber)).toBeVisible({ timeout: 10_000 });
    await page.getByRole('link', { name: 'Manage' }).first().click();
    await expect(page).toHaveURL(new RegExp(`/orders/${ids.sellerOrderAId}`), { timeout: 10_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'order-detail.png'), fullPage: true });

    await page.getByRole('button', { name: 'Prepare Shipment' }).click();
    await expect(page.getByText(`Prepare Shipment for ${ids.sellerOrderANumber}`)).toBeVisible();

    // Overshipment guard (ordered 2, try 5)
    await page.getByLabel('Ship qty').fill('5');
    await page.getByRole('button', { name: 'Create Shipment' }).click();
    await expect(page.getByText(/only \d+ remain unshipped|cannot ship|exceed/i)).toBeVisible({ timeout: 10_000 });

    // Valid shipment with prefilled qty 2 and external courier tracking
    await page.getByLabel('Shipping Method').selectOption('COURIER');
    await page.getByLabel('Courier Name (optional)').fill('Delhivery');
    await page.getByLabel('Tracking Number (optional)').fill(`DLV${runId.toUpperCase()}`);
    await page.getByLabel('Ship qty').fill('2');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'prepare-shipment.png'), fullPage: true });

    await page.getByRole('button', { name: 'Create Shipment' }).click();
    await expect(page).toHaveURL(/\/shipments\/[a-f0-9]{24}/, { timeout: 15_000 });
    const urlParts = page.url().split('/');
    ids.createdShipmentId = urlParts[urlParts.length - 1];
    await expect(page.getByText('Delhivery')).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'shipment-detail.png'), fullPage: true });

    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toHaveLength(0);
  });

  test('3. Returns, Finance, Settlements & Support with auto-associated order & conversation thread', async ({ page }) => {
    await loginAsSellerA(page);
    // Returns
    await page.getByRole('link', { name: 'Returns' }).first().click();
    await expect(page).toHaveURL(/\/returns$/, { timeout: 10_000 });
    await expect(page.getByText(ids.returnNumber)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Sandbox Refunds Only')).toBeVisible();
    await expect(page.getByText(/Eligible refund \(auto\)/i)).toBeVisible();
    await page.getByRole('button', { name: 'Approve' }).click();
    await expect(page.getByText('APPROVED')).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'returns-desktop.png'), fullPage: true });

    const axeRet = await new AxeBuilder({ page }).analyze();
    expect(axeRet.violations).toHaveLength(0);

    // Finance: Earnings & Settlements
    await page.getByRole('link', { name: 'Finance' }).first().click();
    await expect(page).toHaveURL(/\/finance/, { timeout: 10_000 });
    await expect(page.getByText('Test / Sandbox — Not Withdrawable Money')).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'finance-earnings.png'), fullPage: true });

    const stlLink = page.getByRole('link', { name: /Settlements/i }).first();
    if (await stlLink.count()) {
      await stlLink.click();
      await expect(page.getByText('Sandbox — Live Payouts Disabled')).toBeVisible({ timeout: 10_000 });
      await expect(page.getByText(ids.settlementRef)).toBeVisible({ timeout: 10_000 });
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'finance-settlements.png'), fullPage: true });
    }

    const axeFin = await new AxeBuilder({ page }).analyze();
    expect(axeFin.violations).toHaveLength(0);

    // Support: Category + Related Order picker (NO manual MongoDB ID!) + Conversation reply
    await page.getByRole('link', { name: 'Support' }).first().click();
    await expect(page).toHaveURL(/\/support$/, { timeout: 10_000 });
    await page.getByLabel('Issue Category').selectOption('ORDER');
    await page.getByLabel('Related Order (optional)').selectOption(ids.sellerOrderAId);
    await page.getByLabel('Subject').fill(`Order delay help ${runId}`);
    await page.getByLabel('Description').fill('Need confirmation on courier pickup timeline.');
    await page.getByRole('button', { name: 'Open Ticket' }).click();
    await expect(page.getByText(`Order delay help ${runId}`)).toBeVisible({ timeout: 10_000 });

    await page.getByRole('button', { name: 'Conversation' }).first().click();
    await page.getByLabel('Reply to support ticket').fill('Adding extra tracking context.');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByText('Adding extra tracking context.')).toBeVisible({ timeout: 10_000 });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'support-mobile.png'), fullPage: true });

    const axeSup = await new AxeBuilder({ page }).analyze();
    expect(axeSup.violations).toHaveLength(0);

    // Capture ticket id for cleanup
    await mongoose.connect(mongoUri, { dbName: 'skinfinity_test' });
    const tDoc = await mongoose.connection.db!.collection('support_tickets').findOne({ subject: `Order delay help ${runId}` });
    expect(tDoc?.ticketNumber).toBeTruthy();
    ids.createdTicketId = tDoc!._id.toString();
    await mongoose.disconnect();
  });
});
