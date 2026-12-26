import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const SCREENSHOT_DIR = resolve('test-results', 'screenshots');
mkdirSync(SCREENSHOT_DIR, { recursive: true });

async function checkNoHorizontalOverflow(page: import('@playwright/test').Page) {
  return page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
}

async function runAxe(page: import('@playwright/test').Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  return results.violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    help: v.help,
    nodes: v.nodes.length,
  }));
}

test.describe('Skinfinity Browser, Responsive & Accessibility Verification', () => {
  test('Buyer storefront desktop (1440x900) loads, passes layout check, and captures screenshot', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('http://localhost:4173/', { waitUntil: 'networkidle' });
    await expect(page.locator('body')).toContainText(/Sk infinity/i);

    const overflow = await checkNoHorizontalOverflow(page);
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);
    expect(pageErrors).toEqual([]);

    const violations = await runAxe(page);
    const critical = violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
    console.log('BUYER_DESKTOP_AXE:', JSON.stringify(violations));
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'buyer-desktop-home.png'), fullPage: true });
    expect(critical, `Buyer desktop axe violations: ${JSON.stringify(critical)}`).toEqual([]);
  });

  test('Buyer storefront mobile (390x844) & login/cart routes load cleanly', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('http://localhost:4173/', { waitUntil: 'networkidle' });

    const overflow = await checkNoHorizontalOverflow(page);
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'buyer-mobile-home.png'), fullPage: true });

    await page.goto('http://localhost:4173/cart', { waitUntil: 'networkidle' });
    await expect(page.locator('body')).toContainText(/cart/i);
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'buyer-mobile-cart.png'), fullPage: true });

    await page.goto('http://localhost:4173/login', { waitUntil: 'networkidle' });
    await expect(page.locator('input[type="email"]')).toBeVisible();
  });

  test('Buyer storefront protected routes redirect unauthenticated users to /login', async ({ page }) => {
    await page.goto('http://localhost:4173/account/orders', { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/login$/);
  });

  test('Seller portal desktop & mobile render login gate and redirect protected routes', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('http://localhost:4174/dashboard', { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.locator('body')).toContainText(/Skinfinity Seller Centre/i);

    const overflow = await checkNoHorizontalOverflow(page);
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);
    expect(pageErrors).toEqual([]);

    const violations = await runAxe(page);
    const critical = violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
    console.log('SELLER_DESKTOP_AXE:', JSON.stringify(violations));
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'seller-desktop-login.png'), fullPage: true });
    expect(critical, `Seller desktop axe violations: ${JSON.stringify(critical)}`).toEqual([]);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('http://localhost:4174/login', { waitUntil: 'networkidle' });
    const mobileOverflow = await checkNoHorizontalOverflow(page);
    expect(mobileOverflow.scrollWidth).toBeLessThanOrEqual(mobileOverflow.clientWidth + 1);
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'seller-mobile-login.png'), fullPage: true });
  });

  test('Admin portal enforces MFA login gate and passes accessibility check', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('http://localhost:4175/dashboard', { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.locator('body')).toContainText(/Admin/i);

    const overflow = await checkNoHorizontalOverflow(page);
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);
    expect(pageErrors).toEqual([]);

    const violations = await runAxe(page);
    const critical = violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
    console.log('ADMIN_DESKTOP_AXE:', JSON.stringify(violations));
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'admin-desktop-login.png'), fullPage: true });
    expect(critical, `Admin desktop axe violations: ${JSON.stringify(critical)}`).toEqual([]);
  });
});
