import { test, expect, type Browser, type Page } from '@playwright/test';

/**
 * Every screen each role can open must work with the API role gate: no API call may return 403.
 * Writes are blocked (non-GET /api except sign-in), so nothing is saved.
 * Admin page visits can trigger the scheduled backup: run with backup upload disabled
 * (`npm run test:security` does) or check that no backup is due.
 */

const SCREENS: Record<string, { user: [string, string]; routes: string[] }> = {
  cashier: { user: ['retail', 'Retail@123'], routes: ['/pos/retail', '/pos/cash-drawer', '/sales/history', '/sales/returns', '/inventory'] },
  wholesale: { user: ['wholesale', 'Wholesale@123'], routes: ['/pos/wholesale', '/pos/cash-drawer', '/sales/history', '/sales/returns', '/customers', '/customers/:dealer', '/inventory'] },
  admin: {
    user: ['admin', 'Admin@123'],
    routes: ['/dashboard', '/pos/retail', '/pos/wholesale', '/pos/cash-drawer', '/customers', '/customers/:dealer', '/inventory', '/inventory/adjustments', '/inventory/materials', '/inventory/production', '/inventory/products', '/inventory/transfers', '/purchasing/cheques', '/purchasing/ledger', '/purchasing/orders', '/purchasing/suppliers', '/reports', '/sales/history', '/sales/returns', '/settings/backup', '/settings/main-cash', '/settings/promo-codes', '/settings/store', '/settings/users'],
  },
};

async function open(browser: Browser, baseURL: string | undefined, user: [string, string]) {
  const context = await browser.newContext({ baseURL, viewport: { width: 1366, height: 900 } });
  const page = await context.newPage();
  const forbidden: string[] = [];
  // Console errors and React hydration warnings (pages are rendered on the server too).
  const pageErrors: string[] = [];
  const IGNORE = /status of 418|Failed to load resource|Download the React DevTools|\[Fast Refresh\]|\[HMR\]/;
  page.on('console', (m) => {
    if (m.type() === 'error' && !IGNORE.test(m.text())) pageErrors.push(`${new URL(page.url()).pathname}: ${m.text().slice(0, 300)}`);
  });
  page.on('pageerror', (e) => pageErrors.push(`${new URL(page.url()).pathname}: ${e.message.slice(0, 300)}`));
  page.on('response', (r) => {
    if (r.url().includes('/api/') && r.status() === 403) forbidden.push(`${r.request().method()} ${new URL(r.url()).pathname}`);
  });
  await page.route('**/api/**', (r) =>
    r.request().method() === 'GET' || r.request().url().includes('/api/auth/') ? r.continue() : r.fulfill({ status: 418, json: {} })
  );
  await page.goto('/login');
  await page.getByPlaceholder('Enter username').fill(user[0]);
  await page.getByPlaceholder('Enter password').fill(user[1]);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 60_000 });
  return { context, page, forbidden, pageErrors };
}

async function settle(page: Page) {
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(500);
}

for (const [role, { user, routes }] of Object.entries(SCREENS)) {
  test(`${role}: screens make no forbidden API calls`, async ({ browser, baseURL }) => {
    test.setTimeout(600_000);
    const { context, page, forbidden, pageErrors } = await open(browser, baseURL, user);
    const dealers = await (await page.request.get('/api/customers')).json().catch(() => ({}));
    const dealer = dealers?.customers?.find((c: { customerType?: string }) => c.customerType === 'WHOLESALE');
    const sales = (await (await page.request.get('/api/sales?days=3650')).json()).sales ?? [];

    for (const r of routes) {
      if (r.includes(':dealer') && !dealer) continue;
      await page.goto(r.replace(':dealer', dealer?.id ?? ''));
      await settle(page);

      if (r === '/sales/history' && sales[0]) {
        // Open the first invoice (GET /api/sales/[id]).
        await page.getByRole('button', { name: /view|invoice/i }).first().click({ trial: false }).catch(() => {});
        await settle(page);
        await page.keyboard.press('Escape');
      }
      if (r === '/sales/returns' && sales[0]) {
        const box = page.getByLabel('Invoice number');
        if (await box.count()) {
          await box.fill(sales[0].invoiceNumber);
          await box.press('Enter');
          await settle(page);
        }
      }
      if (r === '/pos/wholesale') {
        const search = page.getByRole('combobox').or(page.getByLabel('Search dealer')).first();
        if (await search.count()) {
          await search.click().catch(() => {});
          await page.keyboard.type('a', { delay: 50 });
          await settle(page);
          await page.keyboard.press('Escape');
        }
      }
    }
    await context.close();
    expect(forbidden, `${role} got 403 from`).toEqual([]);
    expect(pageErrors, `${role} console / hydration errors`).toEqual([]);
  });
}
