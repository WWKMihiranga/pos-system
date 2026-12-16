import type { CartItem } from '@/types';

export type PosCartMode = 'RETAIL' | 'WHOLESALE';

const STORAGE_KEY_RETAIL = 'paradent_pos_cart_retail';
const STORAGE_KEY_WHOLESALE = 'paradent_pos_cart_wholesale';

function storageKey(mode: PosCartMode): string {
  return mode === 'WHOLESALE' ? STORAGE_KEY_WHOLESALE : STORAGE_KEY_RETAIL;
}

function isValidCartItem(value: unknown): value is CartItem {
  if (!value || typeof value !== 'object') return false;
  const item = value as CartItem;
  return (
    typeof item.variantId === 'string' &&
    item.variantId.length > 0 &&
    typeof item.quantity === 'number' &&
    item.quantity > 0
  );
}

export function loadPosCart(mode: PosCartMode): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(storageKey(mode));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidCartItem);
  } catch {
    return [];
  }
}

export function savePosCart(mode: PosCartMode, items: CartItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    if (items.length === 0) {
      localStorage.removeItem(storageKey(mode));
      return;
    }
    localStorage.setItem(storageKey(mode), JSON.stringify(items));
  } catch (err) {
    console.error(`Failed to save ${mode} POS cart`, err);
  }
}

export function clearPosCart(mode: PosCartMode): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(storageKey(mode));
  } catch {
    /* ignore */
  }
}

type VariantStockLike = { id: string; stockQuantity: number };

/** Drop missing variants and refresh on-hand stock from the current catalog. */
export function reconcilePosCartWithCatalog<T extends VariantStockLike>(
  cart: CartItem[],
  variants: T[]
): CartItem[] {
  const byId = new Map(variants.map((v) => [v.id, v]));
  return cart
    .map((item) => {
      const variant = byId.get(item.variantId);
      if (!variant) return null;
      return {
        ...item,
        stockQuantity: variant.stockQuantity,
        quantity: Math.min(item.quantity, Math.max(1, variant.stockQuantity)),
      };
    })
    .filter((item): item is CartItem => item !== null && item.quantity > 0);
}
