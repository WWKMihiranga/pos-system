import { test, type Page } from '@playwright/test';
import path from 'node:path';

/**
 * Captures full-page screenshots of every route each role can reach, at phone,
 * tablet and desktop sizes. Output: tests/visual/screenshots/<label>/<role>/<viewport>/<route>.png
 *
 *   npm run baseline                      # label "baseline"
 *   SHOT_LABEL=phase-1 npm run baseline   # capture a later phase for side-by-side review
 *
 * These are reference images for workflow/layout parity review, not pixel-diff assertions.
 */

const LABEL = process.env.SHOT_LABEL || 'baseline';
const OUT = path.join(__dirname, 'screenshots', LABEL);

// Phone and tablet run as touch devices so coarse-pointer styles (bigger targets,
// native pickers) are what gets captured — like the real devices in the shop.
const VIEWPORTS = [
  { name: 'phone-360', width: 360, height: 780, touch: true },
  { name: 'tablet-768', width: 768, height: 1024, touch: true },
  { name: 'desktop-1440', width: 1440, height: 900, touch: false },
] as const;

type Role = {
  key: string;
  username: string;
  password: string;
  routes: string[];
};

const ADMIN_ROUTES = [
  '/dashboard',
  '/pos/retail',
  '/pos/wholesale',
  '/pos/cash-drawer',
  '/inventory',
  '/inventory/products',
  '/inventory/materials',
  '/inventory/production',
  '/inventory/transfers',
  '/inventory/adjustments',
  '/purchasing/suppliers',
  '/purchasing/suppliers/:supplierId',
  '/purchasing/orders',
  '/purchasing/ledger',
  '/purchasing/cheques',
  '/customers',
  '/customers/:customerId',
  '/sales/history',
  '/sales/returns',
  '/reports',
  '/settings/users',
  '/settings/main-cash',
  '/settings/store',
  '/settings/promo-codes',
  '/settings/backup',
  '/design-system',
];

const ROLES: Role[] = [
  {
    key: 'admin',
    username: process.env.ADMIN_USERNAME || 'admin',
    password: process.env.ADMIN_PASSWORD || 'Admin@123',
    routes: ADMIN_ROUTES,
  },
  {
    key: 'cashier',
    username: process.env.RETAIL_USERNAME || 'retail',
    password: process.env.RETAIL_PASSWORD || 'Retail@123',
    routes: [
      '/pos/retail',
      '/pos/cash-drawer?tray=RETAIL',
      '/inventory?pool=RETAIL',
      '/sales/history',
      '/sales/returns',
    ],
  },
  {
    key: 'wholesale',
    username: process.env.WHOLESALE_USERNAME || 'wholesale',
    password: process.env.WHOLESALE_PASSWORD || 'Wholesale@123',
    routes: [
      '/pos/wholesale',
      '/pos/cash-drawer?tray=WHOLESALE',
      '/inventory?pool=WHOLESALE',
      '/customers',
      '/customers/:customerId',
      '/sales/history',
      '/sales/returns',
    ],
  },
];

function fileNameFor(route: string) {
  return (route.replace(/^\//, '').replace(/[/?=&:]+/g, '_') || 'root') + '.png';
}

async function login(page: Page, role: Role) {
  await page.goto('/login');
  await page.waitForLoadState('networkidle');
  await page.getByPlaceholder('Enter username').fill(role.username);
  await page.getByPlaceholder('Enter password').fill(role.password);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 60_000 });
}

async function resolveIds(page: Page) {
  const ids: Record<string, string> = {};
  const customers = await (await page.request.get('/api/customers')).json().catch(() => null);
  const wholesale = customers?.customers?.find((c: { customerType?: string }) => c.customerType === 'WHOLESALE');
  if (wholesale?.id) ids.customerId = wholesale.id;
  const suppliers = await (await page.request.get('/api/suppliers')).json().catch(() => null);
  if (suppliers?.suppliers?.[0]?.id) ids.supplierId = suppliers.suppliers[0].id;
  return ids;
}

async function settle(page: Page) {
  await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => undefined);
  // Let client-side fetches render and the navigation overlay fade out.
  await page.waitForTimeout(800);
}

/**
 * The app scrolls inside <main> (h-screen shell), so Playwright's fullPage only
 * sees one viewport. Grow the viewport to the content height, shoot, restore.
 */
async function shoot(page: Page, file: string, vp: { width: number; height: number }) {
  await page
    .addStyleTag({ content: 'nextjs-portal{display:none!important}' })
    .catch(() => undefined);
  const contentHeight = await page.evaluate(() => {
    const main = document.querySelector('main');
    if (!main) return document.documentElement.scrollHeight;
    const top = main.getBoundingClientRect().top + window.scrollY;
    return Math.ceil(top + main.scrollHeight);
  });
  const height = Math.min(Math.max(vp.height, contentHeight), 12_000);
  if (height !== vp.height) {
    await page.setViewportSize({ width: vp.width, height });
    await page.waitForTimeout(300);
  }
  await page.screenshot({ path: file, fullPage: true });
  if (height !== vp.height) await page.setViewportSize({ width: vp.width, height: vp.height });
}

test.describe.configure({ mode: 'serial' });

test('login screen', async ({ page }) => {
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/login');
    await page.waitForLoadState('networkidle');
    await settle(page);
    await shoot(page, path.join(OUT, 'public', vp.name, 'login.png'), vp);
  }
});

for (const role of ROLES) {
  test(`role: ${role.key}`, async ({ browser, baseURL }) => {
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({
        baseURL,
        viewport: { width: vp.width, height: vp.height },
        hasTouch: vp.touch,
        isMobile: vp.touch,
      });
      const page = await context.newPage();
      await login(page, role);
      const ids = await resolveIds(page);

      for (const raw of role.routes) {
        const missing = [...raw.matchAll(/:(\w+)/g)].map((m) => m[1]).filter((k) => !ids[k]);
        if (missing.length) {
          console.warn(`skip ${raw}: no data for ${missing.join(', ')}`);
          continue;
        }
        const route = raw.replace(/:(\w+)/g, (_, k: string) => ids[k]);
        await page.goto(route);
        await settle(page);
        await shoot(page, path.join(OUT, role.key, vp.name, fileNameFor(raw)), vp);
      }
      await context.close();
    }
  });
}
