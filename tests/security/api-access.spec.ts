import { test, expect, type APIRequestContext, type Browser } from '@playwright/test';
import { API_RULES, canCallApi } from '@/lib/api-access';
import { allowedTrays, canRunCashDrawerAction, scopedChannel, sellableChannels } from '@/lib/api-auth';
import { canAccessRoute } from '@/lib/route-access';
import type { UserRole } from '@/types';
import type { CashDrawerActionPayload } from '@/lib/cash-drawer-types';

/**
 * Server-side role checks (docs/security/ROLE-CHECKS.md §5).
 *
 * Part 1 tests the rules as pure functions. Part 2 calls the running server and must never write
 * data: denied writes target ids that don't exist or send empty bodies, and allowed writes only use
 * endpoints that reject an empty body before touching the database. Backup creation/restore and
 * allowed cash drawer writes are never called.
 *
 * Run: `npm run test:security` (own dev server, backup upload disabled), or against a running
 * server with BASELINE_URL=http://localhost:3000.
 */

const ROLES: UserRole[] = ['SUPER_ADMIN', 'MANAGER', 'CASHIER', 'WHOLESALE_STAFF'];

/** Every API call each screen makes (from the research in ROLE-CHECKS.md §2). */
const SCREEN_CALLS: Record<string, [string, string][]> = {
  '/pos/retail': [['POST', '/api/sales'], ['POST', '/api/promo-codes/validate'], ['POST', '/api/promo-codes/redeem'], ['GET', '/api/cash-drawer'], ['POST', '/api/cash-drawer'], ['GET', '/api/inventory/low-stock-count']],
  '/pos/wholesale': [['POST', '/api/sales'], ['GET', '/api/customers'], ['POST', '/api/customers'], ['GET', '/api/customers/x'], ['PATCH', '/api/customers/x'], ['GET', '/api/cash-drawer'], ['POST', '/api/cash-drawer']],
  '/pos/cash-drawer': [['GET', '/api/cash-drawer'], ['POST', '/api/cash-drawer']],
  '/sales/history': [['GET', '/api/sales'], ['GET', '/api/sales/x']],
  '/sales/returns': [['GET', '/api/returns'], ['POST', '/api/returns'], ['GET', '/api/returns/lookup'], ['GET', '/api/cash-drawer']],
  '/customers': [['GET', '/api/customers'], ['POST', '/api/customers'], ['GET', '/api/customers/x'], ['PATCH', '/api/customers/x']],
  '/customers/x': [['GET', '/api/customers/x'], ['PATCH', '/api/customers/x'], ['GET', '/api/customers/x/ledger'], ['POST', '/api/customers/x/payments'], ['GET', '/api/sales/x']],
  '/inventory/products': [['GET', '/api/products'], ['POST', '/api/products'], ['PATCH', '/api/products/x'], ['DELETE', '/api/products/x'], ['POST', '/api/products/x/variants'], ['PATCH', '/api/products/x/variants/y'], ['GET', '/api/brands'], ['POST', '/api/brands'], ['PATCH', '/api/brands/x'], ['DELETE', '/api/brands/x'], ['GET', '/api/categories'], ['POST', '/api/categories'], ['PATCH', '/api/categories/x'], ['DELETE', '/api/categories/x'], ['POST', '/api/uploads/product-image']],
  '/inventory/materials': [['GET', '/api/materials'], ['PATCH', '/api/materials/x'], ['DELETE', '/api/materials/x'], ['GET', '/api/material-types'], ['POST', '/api/material-types'], ['PATCH', '/api/material-types/x'], ['DELETE', '/api/material-types/x'], ['GET', '/api/material-recipes'], ['POST', '/api/material-recipes'], ['PATCH', '/api/material-recipes/x'], ['DELETE', '/api/material-recipes/x'], ['POST', '/api/material-recipes/x/execute']],
  '/inventory/production': [['GET', '/api/production-lines'], ['POST', '/api/production-lines'], ['GET', '/api/production-lines/x'], ['PUT', '/api/production-lines/x'], ['PATCH', '/api/production-lines/x'], ['POST', '/api/production-lines/x'], ['DELETE', '/api/production-lines/x'], ['POST', '/api/production-lines/x/complete']],
  '/inventory/transfers': [['GET', '/api/inventory/transfer'], ['POST', '/api/inventory/transfer']],
  '/inventory/adjustments': [['GET', '/api/inventory/adjustments'], ['POST', '/api/inventory/adjustments']],
  '/purchasing/cheques': [['GET', '/api/cheques'], ['POST', '/api/cheques'], ['PATCH', '/api/cheques/x'], ['DELETE', '/api/cheques/x'], ['POST', '/api/bank-accounts'], ['GET', '/api/bank-accounts']],
  '/purchasing/orders': [['GET', '/api/purchase-orders'], ['POST', '/api/purchase-orders'], ['PATCH', '/api/purchase-orders/x'], ['DELETE', '/api/purchase-orders/x'], ['POST', '/api/purchase-orders/x/receive'], ['GET', '/api/material-types'], ['GET', '/api/cash-drawer']],
  '/purchasing/ledger': [['GET', '/api/purchase-ledger']],
  '/purchasing/suppliers': [['GET', '/api/suppliers'], ['POST', '/api/suppliers'], ['GET', '/api/suppliers/x'], ['PATCH', '/api/suppliers/x'], ['DELETE', '/api/suppliers/x']],
  '/purchasing/suppliers/x': [['GET', '/api/suppliers/x'], ['GET', '/api/suppliers/x/ledger'], ['POST', '/api/suppliers/x/payments'], ['GET', '/api/cheques'], ['GET', '/api/cash-drawer']],
  '/reports': [['GET', '/api/analytics']],
  '/settings/promo-codes': [['GET', '/api/promo-codes'], ['POST', '/api/promo-codes'], ['GET', '/api/promo-codes/x'], ['PATCH', '/api/promo-codes/x'], ['DELETE', '/api/promo-codes/x']],
  '/settings/store': [['GET', '/api/settings/store'], ['PATCH', '/api/settings/store']],
  '/settings/backup': [['GET', '/api/settings/backup'], ['POST', '/api/settings/backup'], ['PATCH', '/api/settings/backup'], ['DELETE', '/api/settings/backup/x'], ['GET', '/api/settings/backup/x/download'], ['POST', '/api/settings/backup/x/restore'], ['POST', '/api/settings/backup/upload-restore']],
  '/settings/main-cash': [['GET', '/api/cash-drawer'], ['POST', '/api/cash-drawer']],
};

test.describe('rules (pure)', () => {
  test('every screen a role can open can make all of its API calls', () => {
    const missing: string[] = [];
    for (const role of ROLES) {
      for (const [screen, calls] of Object.entries(SCREEN_CALLS)) {
        if (!canAccessRoute(role, screen)) continue;
        for (const [m, p] of calls) if (!canCallApi(role, m, p)) missing.push(`${role} ${screen} → ${m} ${p}`);
      }
    }
    expect(missing).toEqual([]);
  });

  test('every listed rule pattern is reachable (no shadowing by an earlier rule)', () => {
    const samples = API_RULES.map((r) => r.path.replace('/**', '/a/b').replace('/*', '/a'));
    samples.forEach((sample, i) => {
      const first = API_RULES.findIndex((r) => new RegExp(`^${r.path.split('/').map((s) => (s === '**' ? '.+' : s === '*' ? '[^/]+' : s)).join('/')}/?$`).test(sample));
      expect(first, `${API_RULES[i].path} is shadowed by ${API_RULES[first]?.path}`).toBe(i);
    });
  });

  const expectations: [UserRole, string, string, boolean][] = [
    // Cashier: till, cash drawer, history, returns, promo at the till.
    ['CASHIER', 'GET', '/api/cash-drawer', true],
    ['CASHIER', 'POST', '/api/sales', true],
    ['CASHIER', 'GET', '/api/sales', true],
    ['CASHIER', 'GET', '/api/sales/abc', true],
    ['CASHIER', 'GET', '/api/returns/lookup', true],
    ['CASHIER', 'POST', '/api/returns', true],
    ['CASHIER', 'POST', '/api/promo-codes/validate', true],
    ['CASHIER', 'GET', '/api/inventory/low-stock-count', true],
    ['CASHIER', 'GET', '/api/customers', false],
    ['CASHIER', 'GET', '/api/products', false],
    ['CASHIER', 'POST', '/api/products', false],
    ['CASHIER', 'GET', '/api/settings/backup', false],
    ['CASHIER', 'GET', '/api/settings/backup/abc/download', false],
    ['CASHIER', 'POST', '/api/settings/backup/abc/restore', false],
    ['CASHIER', 'POST', '/api/settings/backup/upload-restore', false],
    ['CASHIER', 'GET', '/api/analytics', false],
    ['CASHIER', 'PATCH', '/api/settings/store', false],
    ['CASHIER', 'GET', '/api/promo-codes', false],
    ['CASHIER', 'POST', '/api/sales/abc/payments', false],
    ['CASHIER', 'GET', '/api/suppliers', false],
    ['CASHIER', 'POST', '/api/cheques', false],
    ['CASHIER', 'GET', '/api/does-not-exist', false],
    // Wholesale: till, dealers, history, returns.
    ['WHOLESALE_STAFF', 'GET', '/api/customers', true],
    ['WHOLESALE_STAFF', 'POST', '/api/customers/abc/payments', true],
    ['WHOLESALE_STAFF', 'GET', '/api/customers/abc/ledger', true],
    ['WHOLESALE_STAFF', 'POST', '/api/sales', true],
    ['WHOLESALE_STAFF', 'GET', '/api/products', false],
    ['WHOLESALE_STAFF', 'GET', '/api/settings/backup', false],
    ['WHOLESALE_STAFF', 'GET', '/api/purchase-orders', false],
    ['WHOLESALE_STAFF', 'DELETE', '/api/suppliers/abc', false],
    ['WHOLESALE_STAFF', 'POST', '/api/inventory/transfer', false],
    // Manager (no login today): everything except backups.
    ['MANAGER', 'GET', '/api/products', true],
    ['MANAGER', 'GET', '/api/settings/backup', false],
    ['MANAGER', 'GET', '/api/does-not-exist', false],
    // Admin: unchanged.
    ['SUPER_ADMIN', 'POST', '/api/settings/backup/abc/restore', true],
    ['SUPER_ADMIN', 'GET', '/api/does-not-exist', true],
  ];
  for (const [role, m, p, ok] of expectations) {
    test(`${role} ${m} ${p} → ${ok ? 'allowed' : 'denied'}`, () => expect(canCallApi(role, m, p)).toBe(ok));
  }

  test('cash drawer actions by tray', () => {
    const a = (action: string, extra: object) => ({ action, ...extra }) as unknown as CashDrawerActionPayload;
    expect(allowedTrays('CASHIER')).toEqual(['RETAIL']);
    expect(allowedTrays('WHOLESALE_STAFF')).toEqual(['WHOLESALE']);
    expect(allowedTrays('MANAGER')).toEqual(['RETAIL', 'WHOLESALE', 'MAIN']);
    const cases: [UserRole, CashDrawerActionPayload, boolean][] = [
      ['CASHIER', a('recordCashSale', { tray: 'RETAIL', amount: 1 }), true],
      ['CASHIER', a('recordCashAdd', { tray: 'WHOLESALE', amount: 1 }), false],
      ['CASHIER', a('recordCashDrop', { tray: 'MAIN', amount: 1 }), false],
      ['CASHIER', a('addCashFromMainToPosTray', { tray: 'RETAIL', amount: 1, reason: 'x' }), true],
      ['CASHIER', a('dropCashFromPosTray', { tray: 'RETAIL', amount: 1, reason: 'x' }), true],
      ['CASHIER', a('resetPosCashDrawerWithMainSync', { tray: 'RETAIL', newFloat: 1 }), true],
      ['CASHIER', a('transfer', { fromTray: 'MAIN', toTray: 'RETAIL', amount: 1, reason: 'x' }), false],
      ['CASHIER', a('recordCashSale', {}), false],
      ['WHOLESALE_STAFF', a('recordCashSale', { tray: 'WHOLESALE', amount: 1 }), true],
      ['WHOLESALE_STAFF', a('addCashFromMainToPosTray', { tray: 'WHOLESALE', amount: 1, reason: 'x' }), true],
      ['WHOLESALE_STAFF', a('resetCashDrawer', { tray: 'RETAIL', newFloat: 1 }), false],
      ['MANAGER', a('recordCashAdd', { tray: 'MAIN', amount: 1 }), true],
      ['MANAGER', a('transfer', { fromTray: 'MAIN', toTray: 'RETAIL', amount: 1, reason: 'x' }), false],
      ['SUPER_ADMIN', a('transfer', { fromTray: 'MAIN', toTray: 'RETAIL', amount: 1, reason: 'x' }), true],
    ];
    for (const [role, payload, ok] of cases) expect(canRunCashDrawerAction(role, payload), `${role} ${JSON.stringify(payload)}`).toBe(ok);
  });

  test('sale channels', () => {
    expect(sellableChannels('CASHIER')).toEqual(['RETAIL']);
    expect(sellableChannels('WHOLESALE_STAFF')).toEqual(['WHOLESALE']);
    expect(sellableChannels('SUPER_ADMIN')).toEqual(['RETAIL', 'WHOLESALE']);
    expect(scopedChannel('CASHIER')).toBe('RETAIL');
    expect(scopedChannel('WHOLESALE_STAFF')).toBe('WHOLESALE');
    expect(scopedChannel('SUPER_ADMIN')).toBeNull();
    expect(scopedChannel('MANAGER')).toBeNull();
  });
});

async function signIn(browser: Browser, baseURL: string | undefined, user: string, pass: string): Promise<APIRequestContext> {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await page.goto('/login');
  await page.getByPlaceholder('Enter username').fill(user);
  await page.getByPlaceholder('Enter password').fill(pass);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 60_000 });
  return context.request;
}

test.describe('server (no writes)', () => {
  test.describe.configure({ mode: 'serial' });
  const FAKE = 'role-check-does-not-exist';
  let admin: APIRequestContext, cashier: APIRequestContext, wholesale: APIRequestContext;
  let retailSale: { id: string; invoiceNumber: string } | undefined;
  let wholesaleSale: { id: string; invoiceNumber: string } | undefined;

  test.beforeAll(async ({ browser, baseURL }) => {
    test.setTimeout(180_000);
    admin = await signIn(browser, baseURL, 'admin', 'Admin@123');
    cashier = await signIn(browser, baseURL, 'retail', 'Retail@123');
    wholesale = await signIn(browser, baseURL, 'wholesale', 'Wholesale@123');
    const pick = async (type: string) => ((await (await admin.get(`/api/sales?saleType=${type}&days=3650`)).json()).sales ?? [])[0];
    retailSale = await pick('RETAIL');
    wholesaleSale = await pick('WHOLESALE');
  });

  test('signed out: every API is 401', async ({ playwright, baseURL }) => {
    const anon = await playwright.request.newContext({ baseURL });
    expect((await anon.get('/api/sales')).status()).toBe(401);
    expect((await anon.get('/api/settings/backup')).status()).toBe(401);
  });

  test('cashier is denied admin and wholesale APIs (403)', async () => {
    const denied: [string, string, object?][] = [
      ['GET', '/api/settings/backup'],
      ['GET', `/api/settings/backup/${FAKE}/download`],
      ['POST', `/api/settings/backup/${FAKE}/restore`, {}],
      ['DELETE', `/api/settings/backup/${FAKE}`],
      ['GET', '/api/analytics'],
      ['GET', '/api/products'],
      ['DELETE', `/api/products/${FAKE}`],
      ['PATCH', `/api/products/${FAKE}`, {}],
      ['GET', '/api/customers'],
      ['GET', '/api/suppliers'],
      ['DELETE', `/api/suppliers/${FAKE}`],
      ['GET', '/api/purchase-orders'],
      ['DELETE', `/api/cheques/${FAKE}`],
      ['GET', '/api/settings/store'],
      ['GET', '/api/promo-codes'],
      ['DELETE', `/api/promo-codes/${FAKE}`],
      ['POST', `/api/sales/${FAKE}/payments`, {}],
      // Body-level rules: denied before anything is written.
      ['POST', '/api/sales', { saleType: 'WHOLESALE' }],
      ['POST', '/api/cash-drawer', { action: 'recordCashAdd', tray: 'WHOLESALE', amount: 0 }],
      ['POST', '/api/cash-drawer', { action: 'recordCashDrop', tray: 'MAIN', amount: 0 }],
      ['POST', '/api/cash-drawer', { action: 'transfer', fromTray: 'MAIN', toTray: 'RETAIL', amount: 0, reason: 'role check test' }],
    ];
    for (const [m, p, body] of denied) {
      const r = await cashier.fetch(p, { method: m, data: body });
      expect(r.status(), `${m} ${p}`).toBe(403);
      expect((await r.json()).error).toBeTruthy();
    }
  });

  test('wholesale staff is denied admin and retail APIs (403)', async () => {
    const denied: [string, string, object?][] = [
      ['GET', '/api/settings/backup'],
      ['GET', '/api/products'],
      ['GET', '/api/analytics'],
      ['GET', '/api/purchase-ledger'],
      ['DELETE', `/api/customers/${FAKE}`], // handler rule (admin only), unchanged
      ['POST', '/api/sales', { saleType: 'RETAIL' }],
      ['POST', '/api/cash-drawer', { action: 'resetCashDrawer', tray: 'RETAIL', newFloat: 0 }],
    ];
    for (const [m, p, body] of denied) {
      expect((await wholesale.fetch(p, { method: m, data: body })).status(), `${m} ${p}`).toBe(403);
    }
  });

  test('allowed calls still pass the gate', async () => {
    const notForbidden = async (ctx: APIRequestContext, m: string, p: string, body?: object) => {
      const r = await ctx.fetch(p, { method: m, data: body });
      expect(r.status(), `${m} ${p}`).not.toBe(403);
      expect(r.status(), `${m} ${p}`).not.toBe(401);
    };
    // Reads
    for (const p of ['/api/cash-drawer', '/api/sales', '/api/returns', '/api/inventory/low-stock-count']) {
      await notForbidden(cashier, 'GET', p);
      await notForbidden(wholesale, 'GET', p);
    }
    await notForbidden(wholesale, 'GET', '/api/customers');
    for (const p of ['/api/products', '/api/analytics', '/api/settings/backup', '/api/settings/store', '/api/suppliers', '/api/purchase-ledger']) {
      await notForbidden(admin, 'GET', p);
    }
    // Writes that are rejected with 400 before any database change
    await notForbidden(cashier, 'POST', '/api/sales', { saleType: 'RETAIL' }); // no invoice → 400
    await notForbidden(wholesale, 'POST', '/api/sales', { saleType: 'WHOLESALE' });
    await notForbidden(cashier, 'POST', '/api/returns', {}); // no items → 400
    await notForbidden(cashier, 'POST', '/api/promo-codes/redeem', {}); // no code → 400
    await notForbidden(wholesale, 'POST', '/api/customers', {}); // no name → 400
    await notForbidden(wholesale, 'POST', `/api/customers/${FAKE}/payments`, {}); // no amount → 400
  });

  test('channel scoping: history, sale detail, returns', async () => {
    const sales = (await (await cashier.get('/api/sales?saleType=WHOLESALE&days=3650')).json()).sales as { saleType: string }[];
    expect(sales.every((s) => s.saleType === 'RETAIL')).toBe(true);
    const wsales = (await (await wholesale.get('/api/sales?days=3650')).json()).sales as { saleType: string }[];
    expect(wsales.every((s) => s.saleType === 'WHOLESALE')).toBe(true);

    const cReturns = (await (await cashier.get('/api/returns')).json()).returns as { sale: { saleType: string } }[];
    expect(cReturns.every((r) => r.sale.saleType === 'RETAIL')).toBe(true);

    const wReturns = (await (await wholesale.get('/api/returns')).json()).returns as { sale: { saleType: string } }[];
    expect(wReturns.every((r) => r.sale.saleType === 'WHOLESALE')).toBe(true);

    expect(wholesaleSale, 'needs at least one wholesale sale in the database').toBeTruthy();
    expect(retailSale, 'needs at least one retail sale in the database').toBeTruthy();
    if (wholesaleSale) {
      expect((await cashier.get(`/api/sales/${wholesaleSale.id}`)).status()).toBe(403);
      expect((await wholesale.get(`/api/sales/${wholesaleSale.id}`)).status()).toBe(200);
      const look = await cashier.get(`/api/returns/lookup?invoice=${wholesaleSale.invoiceNumber}`);
      expect(look.status()).toBe(403);
      expect((await look.json()).error).toBe('Only retail invoices can be processed here.');
      const ret = await cashier.post('/api/returns', { data: { invoiceNumber: wholesaleSale.invoiceNumber, items: [{ saleItemId: FAKE, quantity: 1 }] } });
      expect(ret.status()).toBe(403);
    }
    if (retailSale) {
      expect((await cashier.get(`/api/sales/${retailSale.id}`)).status()).toBe(200);
      expect((await wholesale.get(`/api/sales/${retailSale.id}`)).status()).toBe(403);
      expect((await admin.get(`/api/sales/${retailSale.id}`)).status()).toBe(200);
    }
  });

  test('cash drawer: till staff see only their own tray and its log', async () => {
    const empty = (t: Record<string, number>) => Object.values(t).every((v) => typeof v !== 'number' || v === 0);
    for (const [api, own, others] of [
      [cashier, 'RETAIL', ['WHOLESALE', 'MAIN']],
      [wholesale, 'WHOLESALE', ['RETAIL', 'MAIN']],
    ] as const) {
      // Asking for another tray's log returns nothing rather than its entries.
      for (const q of ['', `?tray=${others[0]}`, '?tray=MAIN']) {
        const body = await (await api.get(`/api/cash-drawer${q}`)).json();
        expect(body.success).toBe(true);
        expect(body.mainCashSummary).toBeNull();
        for (const t of others) expect(empty(body.trays[t]), `${own} sees ${t}`).toBe(true);
        expect(body.logs.every((l: { terminal?: string; tray?: string }) => (l.terminal ?? l.tray) === own)).toBe(true);
      }
    }
    const adminView = await (await admin.get('/api/cash-drawer')).json();
    expect(adminView.mainCashSummary).not.toBeNull();
  });

  test('low-stock count: till staff get their own channel whatever they ask for', async () => {
    expect((await (await cashier.get('/api/inventory/low-stock-count?scope=WHOLESALE')).json()).scope).toBe('RETAIL');
    expect((await (await wholesale.get('/api/inventory/low-stock-count?scope=RETAIL')).json()).scope).toBe('WHOLESALE');
  });
});
