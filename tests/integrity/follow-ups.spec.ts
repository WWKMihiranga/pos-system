import { test, expect } from '@playwright/test';
import { encode } from 'next-auth/jwt';
import { db as prismaDb } from '@/lib/db';
import * as cashServer from '@/lib/cash-drawer-server';
import * as salesRoute from '@/app/api/sales/route';
import * as adjustmentsRoute from '@/app/api/inventory/adjustments/route';
import * as poRoute from '@/app/api/purchase-orders/route';
import * as receiveRoute from '@/app/api/purchase-orders/[id]/receive/route';
import { issueProductionLineMaterialsInTx } from '@/lib/production-line-stock';
import { weightedAverageCost } from '@/lib/weighted-cost';
import { getAuthSecret } from '@/lib/auth-secret';

/**
 * Tests for docs/security/FOLLOW-UPS.md. They write data: guarded to a throwaway database.
 * Run: DATABASE_URL=<…/paradent_pos_integrity_tmp> npm run test:integrity
 */
const URL_OK = /integrity_tmp/.test(process.env.DATABASE_URL ?? '');
test.skip(!URL_OK, 'DATABASE_URL must point at the throwaway paradent_pos_integrity_tmp database');

/* eslint-disable @typescript-eslint/no-explicit-any */
const db: any = prismaDb;
const cash: any = cashServer;
let cookie = '';
const RUN = `F${Date.now().toString(36).toUpperCase()}`;
let n = 0;
const uid = (p: string) => `${p}-${RUN}-${++n}`;

const req = (path: string, method: string, body?: unknown) =>
  new Request(`http://localhost${path}`, {
    method,
    headers: { 'content-type': 'application/json', cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const params = <T extends Record<string, string>>(o: T) => ({ params: Promise.resolve(o) });

async function makeVariant(stock: { central?: number; retail?: number; wholesale?: number }, costPrice = 500) {
  const cat = await db.category.create({ data: { name: uid('Cat'), slug: uid('cat').toLowerCase() } });
  const brand = await db.brand.create({ data: { name: uid('Brand') } });
  const product = await db.product.create({ data: { name: uid('Helmet'), slug: uid('helmet').toLowerCase(), categoryId: cat.id, brandId: brand.id } });
  const retail = stock.retail ?? 0, wholesale = stock.wholesale ?? 0, central = stock.central ?? 0;
  return db.productVariant.create({
    data: { productId: product.id, sku: uid('SKU'), barcode: uid('BC'), color: 'Black', size: 'M', retailPrice: 1000, wholesalePrice: 800, costPrice, retailStock: retail, wholesaleStock: wholesale, centralStock: central, stockQuantity: retail + wholesale + central },
  });
}

function retailBody(variantId: string, extra: Record<string, unknown> = {}, unitPrice = 1000) {
  return { invoiceNumber: uid('INV-RET'), saleType: 'RETAIL', subtotal: unitPrice, discountAmount: 0, taxAmount: 0, grandTotal: unitPrice, paidAmount: unitPrice, balanceDue: 0, paymentMethod: 'CASH', items: [{ variantId, quantity: 1, unitPrice, costPrice: 500, discount: 0, totalPrice: unitPrice }], ...extra };
}

function wholesaleBody(variantId: string, customerId: string, extra: Record<string, unknown> = {}) {
  return { invoiceNumber: uid('INV-WS'), saleType: 'WHOLESALE', customerId, subtotal: 800, discountAmount: 0, taxAmount: 0, grandTotal: 800, paidAmount: 800, balanceDue: 0, paymentMethod: 'CASH', items: [{ variantId, quantity: 1, unitPrice: 800, costPrice: 500, discount: 0, totalPrice: 800 }], ...extra };
}

async function trayTotal(tray: string) {
  const r = await db.cashDrawerTray.findUnique({ where: { tray } });
  return r ? r.openingFloat + r.cashSales + r.manualAdds - r.cashDrops : 0;
}

test.beforeAll(async () => {
  const token = await encode({ token: { role: 'SUPER_ADMIN', id: 'usr-admin', username: 'admin', name: 'Admin' }, secret: getAuthSecret() });
  cookie = `next-auth.session-token=${token}`;
  for (const tray of ['RETAIL', 'WHOLESALE', 'MAIN']) await db.cashDrawerTray.upsert({ where: { tray }, create: { tray }, update: {} });
});

test('promo: a code limited to 2 uses is counted with the sale, never overused', async () => {
  const code = uid('PROMO').toUpperCase();
  await db.promoCode.create({ data: { code, discountType: 'FLAT', discountValue: 100, maxUses: 2 } });
  const variants = await Promise.all(Array.from({ length: 5 }, () => makeVariant({ retail: 1 })));
  const res = await Promise.all(
    variants.map((v: any) =>
      salesRoute.POST(req('/api/sales', 'POST', retailBody(v.id, { promoCode: code, discountAmount: 100, grandTotal: 900, paidAmount: 900 })))
    )
  );
  const ok = res.filter((r) => r.ok);
  expect(ok.length).toBe(2);
  expect((await ok[0].json()).promoRedeemed).toBe(true);
  const promo = await db.promoCode.findUnique({ where: { code } });
  expect([promo.usedCount, promo.isActive]).toEqual([2, false]);
});

test('prices: the server refuses wrong retail prices, bad totals and too much dealer discount', async () => {
  const v = await makeVariant({ retail: 5, wholesale: 5 });
  const cheap = await salesRoute.POST(req('/api/sales', 'POST', retailBody(v.id, {}, 500)));
  expect(cheap.status).toBe(400);
  expect((await cheap.json()).error).toMatch(/price/i);

  const badTotal = await salesRoute.POST(req('/api/sales', 'POST', retailBody(v.id, { grandTotal: 10, paidAmount: 10 })));
  expect(badTotal.status).toBe(400);

  const dealer = await db.customer.create({ data: { name: uid('Dealer'), customerType: 'WHOLESALE', wholesaleDiscountPercent: 5 } });
  const tooMuch = await salesRoute.POST(req('/api/sales', 'POST', wholesaleBody(v.id, dealer.id, { discountAmount: 200, grandTotal: 600, paidAmount: 600 })));
  expect(tooMuch.status).toBe(400);
  const allowed = await salesRoute.POST(req('/api/sales', 'POST', wholesaleBody(v.id, dealer.id, { discountAmount: 40, grandTotal: 760, paidAmount: 760 })));
  expect(allowed.ok, `status ${allowed.status}`).toBe(true);

  const after = await db.productVariant.findUnique({ where: { id: v.id } });
  expect([after.retailStock, after.wholesaleStock]).toEqual([5, 4]);
});

test('who: the sale records the signed-in user', async () => {
  const v = await makeVariant({ retail: 1 });
  const r = await salesRoute.POST(req('/api/sales', 'POST', retailBody(v.id)));
  expect(r.ok, `status ${r.status}`).toBe(true);
  const sale = await db.sale.findUnique({ where: { id: (await r.json()).sale.id } });
  expect(sale.userId).toBe('usr-admin');
});

test('wholesale change: topped up from Main Cash inside the sale; nothing moves when it cannot be', async () => {
  const dealer = await db.customer.create({ data: { name: uid('Dealer'), customerType: 'WHOLESALE' } });
  const v = await makeVariant({ wholesale: 2 });
  await cash.serverResetCashDrawer('WHOLESALE', 0, 'test reset');
  await cash.serverResetCashDrawer('MAIN', 500, 'test reset');

  const ok = await salesRoute.POST(req('/api/sales', 'POST', wholesaleBody(v.id, dealer.id, { cashToTray: 800, changeDue: 200 })));
  expect(ok.ok, `status ${ok.status}`).toBe(true);
  expect((await ok.json()).changeFunded).toBe(true);
  expect([await trayTotal('MAIN'), await trayTotal('WHOLESALE')]).toEqual([300, 1000]);

  await cash.serverResetCashDrawer('WHOLESALE', 0, 'test reset');
  await cash.serverResetCashDrawer('MAIN', 50, 'test reset');
  const sales = await db.sale.count();
  const short = await salesRoute.POST(req('/api/sales', 'POST', wholesaleBody(v.id, dealer.id, { cashToTray: 800, changeDue: 200 })));
  expect(short.ok).toBe(false);
  expect((await short.json()).error).toMatch(/Not enough cash to give change/);
  expect([await trayTotal('MAIN'), await trayTotal('WHOLESALE'), await db.sale.count()]).toEqual([50, 0, sales]);
  expect((await db.productVariant.findUnique({ where: { id: v.id } })).wholesaleStock).toBe(1);
});

test('cash log: entries beyond 500 are kept', async () => {
  const note = uid('log-keep');
  await db.cashDrawerLog.createMany({
    data: Array.from({ length: 510 }, (_, i) => ({ logCode: `${note}-${i}`, type: 'CASH_SALE', amount: 1, balanceAfter: 0, note, terminal: 'RETAIL' })),
  });
  await cash.serverRecordCashSale('RETAIL', 1, note);
  expect(await db.cashDrawerLog.count({ where: { note } })).toBe(511);
});

test('cost: receiving a purchase order sets the weighted average cost', async () => {
  expect(weightedAverageCost(10, 500, 10, 700)).toBe(600);
  expect(weightedAverageCost(0, 500, 10, 700)).toBe(700);

  const supplier = await db.supplier.create({ data: { name: uid('Supplier') } });
  const v = await makeVariant({ retail: 10 }, 500);
  const made = await poRoute.POST(req('/api/purchase-orders', 'POST', { supplierId: supplier.id, items: [{ itemType: 'PRODUCT', variantId: v.id, orderedQty: 10, unitCost: 700 }] }));
  expect(made.ok, `status ${made.status}`).toBe(true);
  const order = (await made.json()).order;
  const line = order.items[0];
  const rec = await receiveRoute.POST(req(`/api/purchase-orders/${order.id}/receive`, 'POST', { items: [{ id: line.id, receiveQty: 10, unitCost: 700 }] }), params({ id: order.id }));
  expect(rec.ok, `status ${rec.status}`).toBe(true);
  const after = await db.productVariant.findUnique({ where: { id: v.id } });
  expect([after.stockQuantity, after.costPrice]).toEqual([20, 600]);
});

test('adjustments: 5 simultaneous write-offs of 1 unit on a stock of 3 — exactly 3 succeed', async () => {
  const v = await makeVariant({ retail: 3 });
  const res = await Promise.all(
    Array.from({ length: 5 }, () =>
      adjustmentsRoute.POST(req('/api/inventory/adjustments', 'POST', { variantId: v.id, location: 'RETAIL', type: 'DAMAGE', quantity: 1, reason: 'test', userId: 'someone-else' }))
    )
  );
  expect(res.filter((r) => r.ok).length).toBe(3);
  expect(res.filter((r) => r.status === 400).length).toBe(2);
  const after = await db.productVariant.findUnique({ where: { id: v.id } });
  expect([after.retailStock, after.stockQuantity]).toEqual([0, 0]);
  const rows = await db.stockAdjustment.findMany({ where: { variantId: v.id } });
  expect(rows.every((a: any) => a.userId === 'usr-admin')).toBe(true);
});

test('production: two runs needing 6 of 10 units of a material — only one gets it', async () => {
  const material = await db.material.create({ data: { code: uid('MAT'), name: uid('Shell'), stockQuantity: 10 } });
  const noOpLineUpdate = { update: async () => ({}) };
  const run = () =>
    db.$transaction((tx: any) =>
      issueProductionLineMaterialsInTx({ material: tx.material, productionLineItem: noOpLineUpdate } as any, [
        { id: 'x', materialId: material.id, quantityRequired: 6, unitCost: 1 },
      ])
    );
  const results = await Promise.allSettled([run(), run()]);
  expect(results.filter((r) => r.status === 'fulfilled').length).toBe(1);
  expect((await db.material.findUnique({ where: { id: material.id } })).stockQuantity).toBe(4);
});
