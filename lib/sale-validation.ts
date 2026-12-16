import { variantCatalogPrice } from '@/lib/variant-catalog-price';
import { formatCurrency } from '@/lib/pricing-engine';

/**
 * Server-side checks on what a till sends for a sale (docs/security/FOLLOW-UPS.md item 9).
 * The server recomputes every total instead of trusting the browser:
 *  - retail unit prices must equal the current catalogue price (the retail till has no price
 *    editing; a mismatch means the till is out of date or the request was altered);
 *  - wholesale unit prices may be typed (dealer negotiation) but must be ≥ 0;
 *  - line totals = unit price × quantity; subtotal = sum of lines;
 *  - grand total = subtotal − discount, discount between 0 and the subtotal;
 *  - wholesale discount can't exceed the dealer's discount % (plus any line discounts);
 *  - a promo code's discount must fit inside the discount.
 */

const TOLERANCE = 0.01;

export interface SaleLineInput {
  variantId: string;
  quantity: unknown;
  unitPrice: unknown;
  discount?: unknown;
}

export interface CatalogVariant {
  id: string;
  sku: string;
  retailPrice: number;
  costPrice: number;
}

export interface CheckedLine {
  variantId: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  totalPrice: number;
}

export type SaleCheck =
  | { ok: true; lines: CheckedLine[]; subtotal: number; discountAmount: number; grandTotal: number }
  | { ok: false; error: string };

export function checkSale(input: {
  saleType: 'RETAIL' | 'WHOLESALE';
  items: SaleLineInput[];
  subtotal: unknown;
  discountAmount: unknown;
  grandTotal: unknown;
  catalog: Map<string, CatalogVariant>;
  /** Dealer's wholesale discount % (wholesale only). */
  dealerDiscountPercent?: number;
  /** Discount the promo code gives on this subtotal (retail), if a code was sent. */
  promoDiscount?: number;
}): SaleCheck {
  const lines: CheckedLine[] = [];
  for (const item of input.items) {
    const variant = input.catalog.get(item.variantId);
    if (!variant) return { ok: false, error: `Product variant not found: ${item.variantId}` };

    // Same quantity rule the sale route has always applied.
    const quantity = Math.max(1, parseInt(String(item.quantity), 10) || 1);
    const unitPrice = Number(item.unitPrice);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      return { ok: false, error: `Invalid price for ${variant.sku}` };
    }
    if (input.saleType === 'RETAIL') {
      const current = variantCatalogPrice(variant);
      if (Math.abs(unitPrice - current) > TOLERANCE) {
        return {
          ok: false,
          error: `The price of ${variant.sku} is now ${formatCurrency(current)}. Reload the till to get current prices, then try again.`,
        };
      }
    }
    const totalPrice = unitPrice * quantity;
    const discount = Number(item.discount ?? 0) || 0;
    if (discount < 0 || discount > totalPrice + TOLERANCE) {
      return { ok: false, error: `Invalid discount for ${variant.sku}` };
    }
    lines.push({ variantId: item.variantId, quantity, unitPrice, discount, totalPrice });
  }

  const subtotal = lines.reduce((sum, l) => sum + l.totalPrice, 0);
  const lineDiscounts = lines.reduce((sum, l) => sum + l.discount, 0);
  const sentSubtotal = Number(input.subtotal);
  if (!Number.isFinite(sentSubtotal) || Math.abs(sentSubtotal - subtotal) > TOLERANCE) {
    return { ok: false, error: 'The bill subtotal does not match its items. Reload the till and try again.' };
  }

  const discountAmount = Number(input.discountAmount ?? 0) || 0;
  if (discountAmount < 0 || discountAmount > subtotal + TOLERANCE) {
    return { ok: false, error: 'The discount must be between zero and the subtotal.' };
  }
  if (input.saleType === 'WHOLESALE') {
    const pct = Math.min(100, Math.max(0, input.dealerDiscountPercent ?? 0));
    const allowed = subtotal * (pct / 100) + lineDiscounts;
    if (discountAmount > allowed + TOLERANCE) {
      return { ok: false, error: `The discount is more than this dealer's ${pct}% allowance.` };
    }
  }
  if (input.promoDiscount !== undefined && input.promoDiscount > discountAmount + TOLERANCE) {
    return { ok: false, error: 'The promo discount does not match the bill. Reload the till and try again.' };
  }

  const grandTotal = Math.max(0, subtotal - discountAmount);
  const sentGrand = Number(input.grandTotal);
  if (!Number.isFinite(sentGrand) || Math.abs(sentGrand - grandTotal) > TOLERANCE) {
    return { ok: false, error: 'The bill total does not match its items and discount. Reload the till and try again.' };
  }

  return { ok: true, lines, subtotal, discountAmount, grandTotal };
}
