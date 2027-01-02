import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

const ROOT = path.resolve(__dirname, '..', '..');
const API_DIR = path.join(ROOT, 'apps', 'api');
const BUYER_DIR = path.join(ROOT, 'apps', 'buyer');
const SCREENSHOT_DIR = path.join(ROOT, 'test-results', 'buyer-d5-ux');

const API_PORT = '3099';
const API_BASE = `http://localhost:${API_PORT}/api/v1`;
const BUYER_PORT = '5187';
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

test.describe.serial('D5 Real Browser Buyer Cart, Checkout, Orders & Support UX (skinfinity_test)', () => {
  test.setTimeout(180_000);

  const runId = Date.now().toString(36);
  const password = 'TestStrongPassword!2027';
  const buyerAEmail = `d5.a.${runId}@example.com`;
  const buyerBEmail = `d5.b.${runId}@example.com`;

  let apiProc: ChildProcess | undefined;
  let viteProc: ChildProcess | undefined;
  let mongoose: typeof import('mongoose');
  let mongoUri = '';

  const ids = {
    buyerAId: '',
    buyerBId: '',
    sellerAId: '',
    sellerBId: '',
    catId: '',
    addrGoodId: '',
    addrBadId: '',
    prodAId: '',
    prodASlug: `d5-jacket-${runId}`,
    prodBId: '',
    prodBSlug: `d5-bottle-${runId}`,
    listAId: '',
    listBId: '',
    createdOrderId: '',
    createdTicketId: '',
    seededShipId: '',
    seededRetId: '',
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

    const bAOid = new ObjectId();
    const bBOid = new ObjectId();
    const sAOid = new ObjectId();
    const sBOid = new ObjectId();
    const catOid = new ObjectId();
    ids.buyerAId = bAOid.toString();
    ids.buyerBId = bBOid.toString();
    ids.sellerAId = sAOid.toString();
    ids.sellerBId = sBOid.toString();
    ids.catId = catOid.toString();

    await db.collection('users').insertMany([
      { _id: bAOid, fullName: 'D5 Buyer A', email: buyerAEmail, normalizedEmail: buyerAEmail, passwordHash, roles: ['BUYER'], accountStatus: 'ACTIVE', emailVerified: true, mfaEnabled: false, failedLoginAttempts: 0, createdAt: now, updatedAt: now },
      { _id: bBOid, fullName: 'D5 Buyer B', email: buyerBEmail, normalizedEmail: buyerBEmail, passwordHash, roles: ['BUYER'], accountStatus: 'ACTIVE', emailVerified: true, mfaEnabled: false, failedLoginAttempts: 0, createdAt: now, updatedAt: now },
    ]);

    const addrGood = new ObjectId();
    const addrBad = new ObjectId();
    ids.addrGoodId = addrGood.toString();
    ids.addrBadId = addrBad.toString();
    await db.collection('addresses').insertMany([
      { _id: addrGood, userId: bAOid, recipientName: 'D5 Buyer A', phone: '9876543210', addressLine1: '10 Anna Salai', city: 'Chennai', state: 'Tamil Nadu', pinCode: '600001', country: 'IN', isDefault: true, createdAt: now, updatedAt: now },
      { _id: addrBad, userId: bAOid, recipientName: 'D5 Remote', phone: '9876543210', addressLine1: '99 Remote Road', city: 'Delhi', state: 'Delhi', pinCode: '110001', country: 'IN', isDefault: false, createdAt: now, updatedAt: now },
    ]);

    await db.collection('sellers').insertMany([
      { _id: sAOid, ownerUserId: new ObjectId(), businessName: `D5 Seller Alpha ${runId}`, storeName: `D5 Alpha ${runId}`, storeSlug: `d5-alpha-${runId}`, businessType: 'INDIVIDUAL', verificationStatus: 'APPROVED', accountStatus: 'ACTIVE', createdAt: now, updatedAt: now },
      { _id: sBOid, ownerUserId: new ObjectId(), businessName: `D5 Seller Beta ${runId}`, storeName: `D5 Beta ${runId}`, storeSlug: `d5-beta-${runId}`, businessType: 'INDIVIDUAL', verificationStatus: 'APPROVED', accountStatus: 'ACTIVE', createdAt: now, updatedAt: now },
    ]);

    await db.collection('seller_serviceability').insertMany([
      { sellerId: sAOid, isActive: true, pinCodes: ['600001'], states: [], estimatedMinDays: 2, estimatedMaxDays: 4, shippingChargePaise: 4000, createdAt: now, updatedAt: now },
      { sellerId: sBOid, isActive: true, pinCodes: ['600001'], states: [], estimatedMinDays: 3, estimatedMaxDays: 5, shippingChargePaise: 0, createdAt: now, updatedAt: now },
    ]);

    await db.collection('categories').insertOne({
      _id: catOid, name: `D5 Gear ${runId}`, slug: `d5-gear-${runId}`, isActive: true, level: 0, displayOrder: 1, createdAt: now, updatedAt: now,
    });

    const pAOid = new ObjectId();
    const pBOid = new ObjectId();
    const lAOid = new ObjectId();
    const lBOid = new ObjectId();
    ids.prodAId = pAOid.toString();
    ids.prodBId = pBOid.toString();
    ids.listAId = lAOid.toString();
    ids.listBId = lBOid.toString();

    await db.collection('products').insertMany([
      { _id: pAOid, name: `D5 Trail Jacket ${runId}`, slug: ids.prodASlug, description: 'Weatherproof jacket.', categoryId: catOid, attributes: {}, imageAssetIds: [], createdBySellerId: sAOid, approvalStatus: 'APPROVED', approvedAt: now, createdAt: now, updatedAt: now },
      { _id: pBOid, name: `D5 Steel Bottle ${runId}`, slug: ids.prodBSlug, description: 'Insulated 750ml bottle.', categoryId: catOid, attributes: {}, imageAssetIds: [], createdBySellerId: sBOid, approvalStatus: 'APPROVED', approvedAt: now, createdAt: now, updatedAt: now },
    ]);

    await db.collection('seller_listings').insertMany([
      { _id: lAOid, sellerId: sAOid, productId: pAOid, variantId: null, sellerSku: `D5-JKT-${runId.toUpperCase()}`, sellingPricePaise: 120000, mrpPaise: 160000, currency: 'INR', listingStatus: 'ACTIVE', fulfilmentType: 'SELLER_MANAGED', returnWindowDays: 7, createdAt: now, updatedAt: now },
      { _id: lBOid, sellerId: sBOid, productId: pBOid, variantId: null, sellerSku: `D5-BTL-${runId.toUpperCase()}`, sellingPricePaise: 45000, mrpPaise: 60000, currency: 'INR', listingStatus: 'ACTIVE', fulfilmentType: 'SELLER_MANAGED', returnWindowDays: 7, createdAt: now, updatedAt: now },
    ]);

    await db.collection('inventory').insertMany([
      { sellerId: sAOid, listingId: lAOid, availableQuantity: 10, reservedQuantity: 0, safetyStock: 2, version: 1, createdAt: now, updatedAt: now },
      { sellerId: sBOid, listingId: lBOid, availableQuantity: 10, reservedQuantity: 0, safetyStock: 2, version: 1, createdAt: now, updatedAt: now },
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
        ENABLE_PAYMENT_SIMULATOR: 'true',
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

    const uOids = [ids.buyerAId, ids.buyerBId].filter(Boolean).map((id) => new ObjectId(id));
    const sOids = [ids.sellerAId, ids.sellerBId].filter(Boolean).map((id) => new ObjectId(id));
    if (ids.createdTicketId) {
      await db.collection('support_messages').deleteMany({ ticketId: new ObjectId(ids.createdTicketId) });
      await db.collection('support_tickets').deleteMany({ _id: new ObjectId(ids.createdTicketId) });
    }
    if (uOids.length) {
      await db.collection('support_tickets').deleteMany({ createdByUserId: { $in: uOids } });
      await db.collection('returns').deleteMany({ buyerId: { $in: uOids } });
      const orders = await db.collection('orders').find({ buyerId: { $in: uOids } }).toArray();
      const oOids = orders.map((o) => o._id);
      if (oOids.length) {
        await db.collection('order_status_history').deleteMany({ entityId: { $in: oOids } });
        await db.collection('payments').deleteMany({ parentOrderId: { $in: oOids } });
        await db.collection('payment_attempts').deleteMany({ orderId: { $in: oOids } });
        await db.collection('inventory_reservations').deleteMany({ orderId: { $in: oOids } });
        await db.collection('seller_orders').deleteMany({ parentOrderId: { $in: oOids } });
        await db.collection('ledger_entries').deleteMany({ orderId: { $in: oOids } });
        await db.collection('ledger_transactions').deleteMany({ referenceId: { $in: oOids.map((x) => x.toString()) } });
        await db.collection('orders').deleteMany({ _id: { $in: oOids } });
      }
      await db.collection('carts').deleteMany({ buyerId: { $in: uOids } });
      await db.collection('addresses').deleteMany({ userId: { $in: uOids } });
      await db.collection('notifications').deleteMany({ recipientUserId: { $in: uOids } });
      await db.collection('sessions').deleteMany({ userId: { $in: uOids } });
      await db.collection('users').deleteMany({ _id: { $in: uOids } });
    }
    if (sOids.length) {
      await db.collection('inventory_movements').deleteMany({ sellerId: { $in: sOids } });
      await db.collection('inventory').deleteMany({ sellerId: { $in: sOids } });
      await db.collection('seller_listings').deleteMany({ sellerId: { $in: sOids } });
      await db.collection('products').deleteMany({ createdBySellerId: { $in: sOids } });
      await db.collection('seller_serviceability').deleteMany({ sellerId: { $in: sOids } });
      await db.collection('sellers').deleteMany({ _id: { $in: sOids } });
    }
    if (ids.catId) await db.collection('categories').deleteMany({ _id: new ObjectId(ids.catId) });
    await mongoose.disconnect();
  });

  async function loginAsBuyerA(page: import('@playwright/test').Page) {
    await page.goto(`${BUYER_URL}/login`);
    await page.getByLabel(/Email/i).fill(buyerAEmail);
    await page.getByLabel(/^Password/i).fill(password);
    await page.getByRole('button', { name: /Sign in/i }).click();
    await expect(page).toHaveURL(/\/(account)?$/, { timeout: 15_000 });
  }

  test('1. Multi-seller cart, auto-address checkout, unserviceable guard, split orders & sandbox payment retry', async ({ page }) => {
    await loginAsBuyerA(page);

    // Add Seller A item & Seller B item via real browser PDP interactions
    await page.getByRole('link', { name: 'Products' }).first().click();
    await page.getByText(`D5 Trail Jacket ${runId}`).click();
    await page.getByRole('button', { name: 'Add to Cart' }).click();
    await expect(page.getByText('Added 1 item(s) to your cart.')).toBeVisible({ timeout: 10_000 });

    await page.getByRole('link', { name: 'Products' }).first().click();
    await page.getByText(`D5 Steel Bottle ${runId}`).click();
    await page.getByRole('button', { name: 'Add to Cart' }).click();
    await expect(page.getByText('Added 1 item(s) to your cart.')).toBeVisible({ timeout: 10_000 });

    // Cart page: verify both seller groups & discount badges
    await page.getByRole('link', { name: /Cart/i }).first().click();
    await expect(page).toHaveURL(/\/cart/, { timeout: 10_000 });
    await expect(page.getByText(`D5 Alpha ${runId}`)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(`D5 Beta ${runId}`)).toBeVisible();
    await expect(page.getByText('25% off').first()).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'cart-desktop.png'), fullPage: true });

    const axeCart = await new AxeBuilder({ page }).analyze();
    expect(axeCart.violations).toHaveLength(0);

    // Proceed to Checkout (default serviceable address 600001 auto-selected!)
    await page.getByRole('button', { name: 'Proceed to Checkout' }).click();
    await expect(page).toHaveURL(/\/checkout$/, { timeout: 10_000 });

    // Review quote with serviceable default address
    await page.getByRole('button', { name: 'Review Quote' }).click();
    await expect(page.getByText('2. Seller Order Breakdown & Delivery')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('button', { name: 'Place Order' })).toBeEnabled();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'checkout-review.png'), fullPage: true });

    // Test unserviceable address (110001) blocks Place Order
    await page.getByRole('button', { name: /D5 Remote/i }).click();
    await page.getByRole('button', { name: 'Review Quote' }).click();
    await expect(page.getByText(/does not deliver to PIN code 110001/i).first()).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('button', { name: 'Place Order' })).toBeDisabled();

    // Switch back to serviceable address (600001) & place order
    await page.getByRole('button', { name: /10 Anna Salai/i }).click();
    await page.getByRole('button', { name: 'Review Quote' }).click();
    await expect(page.getByRole('button', { name: 'Place Order' })).toBeEnabled({ timeout: 10_000 });
    await page.getByRole('button', { name: 'Place Order' }).click();

    await expect(page).toHaveURL(/\/checkout\/payment\/[a-f0-9]{24}/, { timeout: 15_000 });
    ids.createdOrderId = page.url().split('/').pop()!;
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'sandbox-payment.png'), fullPage: true });

    // Simulate failure first, then retry success
    await page.getByRole('button', { name: 'Simulate Failure' }).click();
    await expect(page.getByText(/Simulated payment result/i)).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: 'Simulate Payment Success' }).click();

    await expect(page).toHaveURL(new RegExp(`/order-confirmation/${ids.createdOrderId}`), { timeout: 15_000 });
    await expect(page.getByText('Seller Orders (2)')).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'order-confirmation.png'), fullPage: true });

    // Verify MongoDB persistence: 1 parent order, 2 seller orders, payment CAPTURED
    await mongoose.connect(mongoUri, { dbName: 'skinfinity_test' });
    const db = mongoose.connection.db!;
    const orderDoc = await db.collection('orders').findOne({ _id: new mongoose.Types.ObjectId(ids.createdOrderId) });
    expect(orderDoc?.paymentStatus).toBe('CAPTURED');
    const soCount = await db.collection('seller_orders').countDocuments({ parentOrderId: new mongoose.Types.ObjectId(ids.createdOrderId) });
    expect(soCount).toBe(2);
    await mongoose.disconnect();

    const axeConf = await new AxeBuilder({ page }).analyze();
    expect(axeConf.violations).toHaveLength(0);
  });

  test('2. Buy Now opens isolated checkout without losing existing cart', async ({ page }) => {
    await loginAsBuyerA(page);
    await page.getByRole('link', { name: 'Products' }).first().click();
    await page.getByText(`D5 Trail Jacket ${runId}`).click();
    await page.getByRole('button', { name: 'Add to Cart' }).click();
    await expect(page.getByText('Added 1 item(s) to your cart.')).toBeVisible({ timeout: 10_000 });

    await page.getByRole('link', { name: 'Products' }).first().click();
    await page.getByText(`D5 Steel Bottle ${runId}`).click();
    await page.getByRole('button', { name: 'Buy Now' }).click();
    await expect(page).toHaveURL(/\/checkout\?buyNowListingId=/, { timeout: 10_000 });
    await expect(page.getByText('Buy Now — Existing cart preserved')).toBeVisible();
  });

  test('3. Order history, detail, tracking, auto-associated support ticket, conversation & cross-buyer isolation', async ({ page }) => {
    await loginAsBuyerA(page);
    await page.getByRole('link', { name: /Orders/i }).first().click();
    await expect(page).toHaveURL(/\/account\/orders/, { timeout: 10_000 });
    await page.getByRole('link', { name: 'View' }).first().click();
    await expect(page).toHaveURL(new RegExp(`/account/orders/${ids.createdOrderId}`), { timeout: 10_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'order-detail.png'), fullPage: true });

    // Tracking timeline page
    await page.getByRole('link', { name: 'Track Shipments' }).click();
    await expect(page).toHaveURL(new RegExp(`/account/orders/${ids.createdOrderId}/tracking`), { timeout: 10_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'tracking-desktop.png'), fullPage: true });

    // Navigate back to Order Detail -> Need Help? (auto-preselects order!)
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/account/orders/${ids.createdOrderId}$`), { timeout: 10_000 });
    await page.getByRole('link', { name: 'Need Help?' }).click();
    await expect(page).toHaveURL(new RegExp(`/account/support\\?orderId=${ids.createdOrderId}`), { timeout: 10_000 });

    await page.getByLabel('Issue Category').selectOption('DELIVERY');
    await page.getByLabel('Subject').fill(`Delivery inquiry ${runId}`);
    await page.getByLabel('Description').fill('Checking estimated delivery schedule.');
    await page.getByRole('button', { name: 'Submit Ticket' }).click();
    await expect(page.getByText(`Delivery inquiry ${runId}`)).toBeVisible({ timeout: 10_000 });

    await page.getByRole('button', { name: 'Conversation' }).first().click();
    await page.getByLabel('Reply to support ticket').fill('Thanks for checking.');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByText('Thanks for checking.')).toBeVisible({ timeout: 10_000 });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'support-mobile.png'), fullPage: true });

    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toHaveLength(0);

    // Cross-buyer isolation check via API
    const loginBRes = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: buyerBEmail, password }),
    });
    const loginBJson = (await loginBRes.json()) as { accessToken?: string; data?: { accessToken?: string } };
    const tokenB = loginBJson.accessToken ?? loginBJson.data?.accessToken ?? '';
    const crossOrderRes = await fetch(`${API_BASE}/orders/${ids.createdOrderId}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    expect([403, 404]).toContain(crossOrderRes.status);

    await mongoose.connect(mongoUri, { dbName: 'skinfinity_test' });
    const tDoc = await mongoose.connection.db!.collection('support_tickets').findOne({ subject: `Delivery inquiry ${runId}` });
    expect(tDoc?.ticketNumber).toBeTruthy();
    ids.createdTicketId = tDoc!._id.toString();
    await mongoose.disconnect();
  });
});
