export type PurchaseLineItemType = 'PRODUCT' | 'MATERIAL';

/** Purchase order quantities are whole units only. */
export function normalizePurchaseQty(qty: number, _itemType?: PurchaseLineItemType): number {
  if (!Number.isFinite(qty)) return 0;
  return Math.max(0, Math.round(qty));
}

export function purchaseLineRemaining(
  orderedQty: number,
  receivedQty: number,
  itemType: PurchaseLineItemType
): number {
  const ordered = normalizePurchaseQty(orderedQty, itemType);
  const received = normalizePurchaseQty(receivedQty, itemType);
  const remaining = ordered - received;
  if (remaining <= 1e-9) return 0;
  return Math.max(0, normalizePurchaseQty(remaining, itemType));
}

export function formatPurchaseQtyInputValue(qty: number, itemType: PurchaseLineItemType): string {
  return String(normalizePurchaseQty(Math.max(0, qty), itemType));
}

/** Keep quantity fields as positive integers while typing. */
export function sanitizePurchaseQtyInput(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed === '') return '';
  const digits = trimmed.replace(/[^\d]/g, '');
  if (digits === '') return '';
  return String(Math.max(0, parseInt(digits, 10)));
}
