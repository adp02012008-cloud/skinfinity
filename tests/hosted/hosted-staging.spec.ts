import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const BUYER_URL = 'https://skinfinity-buyer.vercel.app';
const SELLER_URL = 'https://skinfinity-seller.vercel.app';
const ADMIN_URL = 'https://skinfinity-admin.vercel.app';
const SCREENSHOT_DIR = resolve('test-results', 'hosted-screenshots');
mkdirSync(SCREENSHOT_DIR, { recursive: true });

async function checkOverflow(page: import('@playwright/test').Page) {
  return page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
}

async function runAxe(page: import('@playwright/test').Page) {
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  return res.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }));
}

test.describe('Skinfinity Hosted Staging Verification', () => {
  test('Hosted Buyer desktop & mobile load cleanly with 0 critical axe violations', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(BUYER_URL, { waitUntil: 'networkidle' });
    await expect(page.locator('body')).toContainText(/Sk infinity/i);
    const dOverflow = await checkOverflow(page);
    expect(dOverflow.scrollWidth).toBeLessThanOrEqual(dOverflow.clientWidth + 1);
    const axe = await runAxe(page);
    console.log('HOSTED_BUYER_AXE:', JSON.stringify(axe));
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'hosted-buyer-desktop.png'), fullPage: true });
    expect(axe.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BUYER_URL}/cart`, { waitUntil: 'networkidle' });
    const mOverflow = await checkOverflow(page);
    expect(mOverflow.scrollWidth).toBeLessThanOrEqual(mOverflow.clientWidth + 1);
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'hosted-buyer-mobile-cart.png'), fullPage: true });
  });

  test('Hosted Seller login gate & protected route redirect work', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${SELLER_URL}/dashboard`, { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.locator('body')).toContainText(/Skinfinity Seller Centre/i);
    const axe = await runAxe(page);
    console.log('HOSTED_SELLER_AXE:', JSON.stringify(axe));
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'hosted-seller-desktop-login.png'), fullPage: true });
    expect(axe.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);
  });

  test('Hosted Admin MFA login gate & protected route redirect work', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${ADMIN_URL}/dashboard`, { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.locator('body')).toContainText(/Admin/i);
    const axe = await runAxe(page);
    console.log('HOSTED_ADMIN_AXE:', JSON.stringify(axe));
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'hosted-admin-desktop-login.png'), fullPage: true });
    expect(axe.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);
  });
});
