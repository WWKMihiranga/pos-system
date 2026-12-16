import { test, expect } from '@playwright/test';
import { encode } from 'next-auth/jwt';
import { db as prismaDb } from '@/lib/db';
import * as cashServer from '@/lib/cash-drawer-server';
import * as salesRoute from '@/app/api/sales/route';
import * as transferRoute from '@/app/api/inventory/transfer/route';
import * as returnsRoute from '@/app/api/returns/route';
import * as poRoute from '@/app/api/purchase-orders/route';
import * as poIdRoute from '@/app/api/purchase-orders/[id]/route';
import { getAuthSecret } from '@/lib/auth-secret';

/**
 * Data-integrity tests (docs/security/DATA-INTEGRITY.md §3). They write data: guarded to a
 * throwaway database. Run: DATABASE_URL=<…/paradent_pos_integrity_tmp> npm run test:integrity
 */
const URL_OK = /integrity_tmp/.test(process.env.DATABASE_URL ?? '');
test.skip(!URL_OK, 'DATABASE_URL must point at the throwaway paradent_pos_integrity_tmp database');

/* eslint-disable @typescript-eslint/no-explicit-any */
let db: any;
let cash: any;
let routes: Record<string, any> = {};
let cookie = '';
const RUN = `T${Date.now().toString(36).toUpperCase()}`;
let n = 0;
const uid = (p: string) => `${p}-${RUN}-${++n}`;

async function req(path: string, method: string, body?: unknown) {
  return new Request(`http://localhost${path}`, {
    method,
    headers: { 'content-type': 'application/json', cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
const params = (o: Record<string, string>) => ({ params: Promise.resolve(o) });

async function makeVariant(stock: { central?: number; retail?: number; wholesale?: number }) {
  const cat = await db.category.create({ data: { name: uid('Cat'), slug: uid('cat').toLowerCase() } });
  const brand = await db.brand.create({ data: { name: uid('Brand') } });
  const product = await db.product.create({ data: { name: uid('Helmet'), slug: uid('helmet').toLowerCase(), categoryId: cat.id, brandId: brand.id } });
  const retail = stock.retail ?? 0, wholesale = stock.wholesale ?? 0, central = stock.central ?? 0;
  return db.productVariant.create({
    data: { productId: product.id, sku: uid('SKU'), barcode: uid('BC'), color: 'Black', size: 'M', retailPrice: 1000, wholesalePrice: 800, costPrice: 500, retailStock: retail, wholesaleStock: wholesale, centralStock: central, stockQuantity: retail + wholesale + central },
  });
}

function saleBody(variantId: string, invoiceNumber: string, extra: object = {}) {
  return { invoiceNumber, saleType: 'RETAIL', subtotal: 1000, discountAmount: 0, taxAmount: 0, grandTotal: 1000, paidAmount: 1000, balanceDue: 0, paymentMethod: 'CASH', items: [{ variantId, quantity: 1, unitPrice: 1000, costPrice: 500, discount: 0, totalPrice: 1000 }], ...extra };
}

async function trayTotal(tray: string) {
  const r = await db.cashDrawerTray.findUnique({ where: { tray } });
  return r ? r.openingFloat + r.cashSales + r.manualAdds - r.cashDrops : 0;
}

test.beforeAll(async () => {
  db = prismaDb;
  cash = cashServer;
  routes = { sales: salesRoute, transfer: transferRoute, returns: returnsRoute, po: poRoute, poId: poIdRoute };
  const token = await encode({ token: { role: 'SUPER_ADMIN', id: 'usr-admin', username: 'admin' }, secret: getAuthSecret() });
  cookie = `next-auth.session-token=${token}`;
  for (const tray of ['RETAIL', 'WHOLESALE', 'MAIN']) await db.cashDrawerTray.upsert({ where: { tray }, create: { tray }, update: {} });
});


test('cash: 20 simultaneous cash sales on one tray are all counted', async () => {
  await cash.serverResetCashDrawer('RETAIL', 0, 'test reset');
  const note = uid('conc-sale');
  await Promise.all(Array.from({ length: 20 }, () => cash.serverRecordCashSale('RETAIL', 100, note)));
  expect(await trayTotal('RETAIL')).toBe(2000);
  expect(await db.cashDrawerLog.count({ where: { note } })).toBe(20);
});

test('cash: simultaneous in-transaction changes (refunds / main cash) are all counted', async () => {
  const before = await trayTotal('MAIN');
  await Promise.all(Array.from({ length: 10 }, () => db.$transaction((tx: any) => cash.addMainCashInTx(tx, 10, 'conc main add'))));
  expect(await trayTotal('MAIN')).toBe(before + 100);
});

test('cash: simultaneous transfers cannot overdraw a tray', async () => {
  await cash.serverResetCashDrawer('WHOLESALE', 100, 'test reset');
  const results = await Promise.all(Array.from({ length: 5 }, () => cash.serverTransferCashBetweenTrays('WHOLESALE', 'MAIN', 50, 'conc transfer')));
  expect(results.filter((r: any) => r.success).length).toBe(2);
  expect(await trayTotal('WHOLESALE')).toBe(0);
});

test('stock: 5 simultaneous sales for the last 2 units — exactly 2 succeed', async () => {
  const v = await makeVariant({ retail: 2 });
  const res = await Promise.all(Array.from({ length: 5 }, async () => routes.sales.POST(await req('/api/sales', 'POST', saleBody(v.id, uid('INV-RET'))))));
  expect(res.filter((r: Response) => r.ok).length).toBe(2);
  const after = await db.productVariant.findUnique({ where: { id: v.id } });
  expect(after.retailStock).toBe(0);
  expect(after.stockQuantity).toBe(0);
});

test('stock transfer: simultaneous transfers cannot overdraw; numbers stay unique', async () => {
  const v = await makeVariant({ central: 10 });
  const big = await Promise.all([1, 2].map(async () => routes.transfer.POST(await req('/api/inventory/transfer', 'POST', { variantId: v.id, sourceLocation: 'CENTRAL', destinationLocation: 'RETAIL', quantity: 6 }))));
  expect(big.filter((r: Response) => r.ok).length).toBe(1);
  expect((await db.productVariant.findUnique({ where: { id: v.id } })).centralStock).toBe(4);

  const small = await Promise.all(Array.from({ length: 4 }, async () => routes.transfer.POST(await req('/api/inventory/transfer', 'POST', { variantId: v.id, sourceLocation: 'CENTRAL', destinationLocation: 'RETAIL', quantity: 1 }))));
  const bodies = await Promise.all(small.map((r: Response) => r.json()));
  expect(small.map((r: Response) => r.ok)).toEqual([true, true, true, true]);
  const nums = bodies.map((b: any) => b.transfer.transferNumber);
  expect(new Set(nums).size).toBe(4);
  const after = await db.productVariant.findUnique({ where: { id: v.id } });
  expect([after.centralStock, after.retailStock]).toEqual([0, 10]);
  expect(await db.stockTransfer.count({ where: { variantId: v.id } })).toBe(5);
});

test('purchase orders: creating one after deleting an earlier one still works', async () => {
  const supplier = await db.supplier.create({ data: { name: uid('Supplier') } });
  const v = await makeVariant({});
  const body = { supplierId: supplier.id, items: [{ itemType: 'PRODUCT', variantId: v.id, orderedQty: 1, unitCost: 100 }] };
  const made = [];
  for (let i = 0; i < 3; i++) {
    const r = await routes.po.POST(await req('/api/purchase-orders', 'POST', body));
    expect(r.ok, `status ${r.status}`).toBe(true);
    made.push((await r.json()).order);
  }
  const del = await routes.poId.DELETE(await req(`/api/purchase-orders/${made[0].id}`, 'DELETE'), params({ id: made[0].id }));
  expect(del.ok, `status ${del.status}`).toBe(true);
  const again = await Promise.all([1, 2].map(async () => routes.po.POST(await req('/api/purchase-orders', 'POST', body))));
  expect(again.map((r: Response) => r.ok)).toEqual([true, true]);
});

test('returns: simultaneous returns get unique numbers and never exceed what was sold', async () => {
  const v = await makeVariant({ retail: 10 });
  const inv = uid('INV-RET');
  const sold = await routes.sales.POST(await req('/api/sales', 'POST', { ...saleBody(v.id, inv), items: [{ variantId: v.id, quantity: 3, unitPrice: 1000, costPrice: 500, discount: 0, totalPrice: 3000 }], subtotal: 3000, grandTotal: 3000, paidAmount: 3000 }));
  expect(sold.ok, `status ${sold.status}`).toBe(true);
  await cash.serverResetCashDrawer('RETAIL', 100000, 'float for refunds');
  const sale = await db.sale.findUnique({ where: { invoiceNumber: inv }, include: { items: true } });
  const item = sale.items[0];
  const res = await Promise.all(Array.from({ length: 5 }, async () => routes.returns.POST(await req('/api/returns', 'POST', { invoiceNumber: inv, reason: 'test', refundMethod: 'CASH', items: [{ saleItemId: item.id, quantity: 1, refundPrice: 1000 }] }))));
  const ok = res.filter((r: Response) => r.ok).length;
  const returned = await db.saleReturnItem.aggregate({ where: { saleItemId: item.id }, _sum: { quantity: true } });
  expect(returned._sum.quantity).toBe(3);
  expect(ok).toBe(3);
  const numbers = (await db.saleReturn.findMany({ where: { saleId: sale.id }, select: { returnNumber: true } })).map((r: any) => r.returnNumber);
  expect(new Set(numbers).size).toBe(numbers.length);
});

test('invoices: a clashing till number is saved with a suffix and returned', async () => {
  const v = await makeVariant({ retail: 5 });
  const inv = uid('INV-RET');
  const first = await routes.sales.POST(await req('/api/sales', 'POST', saleBody(v.id, inv)));
  expect(first.ok, `status ${first.status}`).toBe(true);
  const second = await routes.sales.POST(await req('/api/sales', 'POST', saleBody(v.id, inv)));
  expect(second.ok, `status ${second.status}`).toBe(true);
  expect((await second.json()).sale.invoiceNumber).toBe(`${inv}-2`);
});

test('cash sale saved with the sale (cashToTray): credited once; nothing when the sale fails', async () => {
  const v = await makeVariant({ retail: 1 });
  await cash.serverResetCashDrawer('RETAIL', 0, 'test reset');
  const ok = await routes.sales.POST(await req('/api/sales', 'POST', saleBody(v.id, uid('INV-RET'), { cashToTray: 1000 })));
  expect(ok.ok, `status ${ok.status}`).toBe(true);
  expect((await ok.json()).cashRecorded).toBe(true);
  expect(await trayTotal('RETAIL')).toBe(1000);
  const fail = await routes.sales.POST(await req('/api/sales', 'POST', saleBody(v.id, uid('INV-RET'), { cashToTray: 1000 })));
  expect(fail.ok).toBe(false);
  expect(await trayTotal('RETAIL')).toBe(1000);
});

test('cash: a reset-with-main-sync racing 10 sales keeps every rupee (tray + main)', async () => {
  await cash.serverResetCashDrawer('RETAIL', 0, 'test reset');
  const before = (await trayTotal('RETAIL')) + (await trayTotal('MAIN'));
  await Promise.all([
    ...Array.from({ length: 10 }, () => cash.serverRecordCashSale('RETAIL', 100, 'race sale')),
    cash.serverResetPosCashDrawerWithMainSync('RETAIL', 300, 'race reset'),
  ]);
  const after = (await trayTotal('RETAIL')) + (await trayTotal('MAIN'));
  expect(after - before).toBe(1000);
});
