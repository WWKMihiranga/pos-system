import { test, expect, type Page, type Browser } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Accessibility scan (WCAG 2.1 A/AA via axe-core). See docs/ui-redesign/RELEASE.md §2.
 *
 * Read-only: every non-GET /api call except sign-in is blocked, so nothing is written.
 * Run against a LOCAL database. Admin page visits can trigger the scheduled backup, so
 * the dev server must run with UPLOADTHING_TOKEN blanked (`npm run a11y` does this when
 * it starts its own server).
 * Report: tests/visual/screenshots/a11y/axe-<viewport>.json. The test fails on any issue.
 */
const AXE = fs.readFileSync(path.join(process.cwd(), 'node_modules/axe-core/axe.min.js'), 'utf8');
const OUT_DIR = path.join('tests/visual/screenshots/a11y');

const ADMIN_ROUTES = [
  '/dashboard', '/customers', '/customers/:dealer', '/inventory', '/inventory/adjustments',
  '/inventory/materials', '/inventory/production', '/inventory/products', '/inventory/transfers',
  '/purchasing/cheques', '/purchasing/ledger', '/purchasing/orders', '/purchasing/suppliers',
  '/reports', '/sales/history', '/sales/returns', '/settings/backup', '/settings/main-cash',
  '/settings/promo-codes', '/settings/store', '/settings/users', '/pos/cash-drawer', '/design-system',
];

type Violation = { id: string; impact: string; help: string; count: number; nodes: { target: string; html: string; why: string }[] };

async function session(browser: Browser, baseURL: string | undefined, w: number, h: number, touch: boolean, user?: [string, string]) {
  const context = await browser.newContext({ baseURL, viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
  const page = await context.newPage();
  await page.route('**/api/**', (r) =>
    r.request().method() === 'GET' || r.request().url().includes('/api/auth/') ? r.continue() : r.fulfill({ status: 418, json: {} })
  );
  if (user) {
    await page.goto('/login');
    await page.waitForLoadState('networkidle');
    await page.getByPlaceholder('Enter username').fill(user[0]);
    await page.getByPlaceholder('Enter password').fill(user[1]);
    await page.getByRole('button', { name: /sign in/i }).click();
    await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 60_000 });
  }
  return { context, page };
}

async function scan(page: Page): Promise<Violation[]> {
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(900);
  await page.addScriptTag({ content: AXE });
  return page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run: (ctx: Document, opts: object) => Promise<{ violations: { id: string; impact: string; help: string; nodes: { target: string[]; html: string; failureSummary: string }[] }[] }> } }).axe;
    const res = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
    return res.violations.map((v) => ({
      id: v.id, impact: v.impact, help: v.help, count: v.nodes.length,
      nodes: v.nodes.slice(0, 6).map((n) => ({ target: n.target.join(' '), html: n.html.slice(0, 180), why: n.failureSummary.slice(0, 220) })),
    }));
  });
}

for (const [vp, w, h, touch] of [['phone', 360, 780, true], ['desktop', 1440, 900, false]] as const) {
  test(`a11y ${vp}`, async ({ browser, baseURL }) => {
    test.setTimeout(900_000);
    const results: Record<string, Violation[]> = {};

    { const { context, page } = await session(browser, baseURL, w, h, touch);
      await page.goto('/login'); results['anon /login'] = await scan(page); await context.close(); }

    { const { context, page } = await session(browser, baseURL, w, h, touch, ['admin', 'Admin@123']);
      const customers = await (await page.request.get('/api/customers')).json();
      const dealer = customers?.customers?.find((c: { customerType?: string }) => c.customerType === 'WHOLESALE');
      for (const r of ADMIN_ROUTES) {
        if (r.includes(':dealer') && !dealer) continue;
        await page.goto(r.replace(':dealer', dealer?.id ?? ''));
        results[`admin ${r}`] = await scan(page);
      }
      await context.close(); }

    for (const [role, user] of [['cashier', ['retail', 'Retail@123']], ['wholesale', ['wholesale', 'Wholesale@123']]] as const) {
      const { context, page } = await session(browser, baseURL, w, h, touch, [...user]);
      results[`${role} ${new URL(page.url()).pathname}`] = await scan(page);
      await context.close();
    }

    fs.mkdirSync(OUT_DIR, { recursive: true });
    fs.writeFileSync(path.join(OUT_DIR, `axe-${vp}.json`), JSON.stringify(results, null, 1));
    const failing = Object.entries(results).filter(([, v]) => v.length).map(([k, v]) => `${k}: ${v.map((x) => `${x.id}×${x.count}`).join(', ')}`);
    expect(failing, `axe issues (details in ${OUT_DIR}/axe-${vp}.json)`).toEqual([]);
  });
}
