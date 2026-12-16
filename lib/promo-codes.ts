import { PromoCode } from '@prisma/client';
import { formatCurrency } from '@/lib/pricing-engine';

export type PromoDiscountType = 'PERCENT' | 'FLAT';

export function normalizePromoCode(code: string) {
  return code.trim().toUpperCase();
}

export function formatPromoLabel(promo: Pick<PromoCode, 'discountType' | 'discountValue'>) {
  if (promo.discountType === 'PERCENT') {
    return `${promo.discountValue}% off`;
  }
  return `${formatCurrency(promo.discountValue)} off`;
}

export function calculatePromoDiscount(
  promo: Pick<PromoCode, 'discountType' | 'discountValue'>,
  subtotal: number
) {
  if (subtotal <= 0) return 0;

  if (promo.discountType === 'PERCENT') {
    return subtotal * (promo.discountValue / 100);
  }

  return Math.min(promo.discountValue, subtotal);
}

export function validatePromoCode(
  promo: PromoCode | null,
  subtotal: number,
  now = new Date()
): { valid: true } | { valid: false; error: string } {
  if (!promo) {
    return { valid: false, error: 'Invalid or expired promo code' };
  }

  if (!promo.isActive) {
    return { valid: false, error: 'This promo code is no longer active' };
  }

  if (promo.validFrom && now < promo.validFrom) {
    return { valid: false, error: 'This promo code is not valid yet' };
  }

  if (promo.validUntil && now > promo.validUntil) {
    return { valid: false, error: 'This promo code has expired' };
  }

  if (promo.maxUses !== null && promo.usedCount >= promo.maxUses) {
    return { valid: false, error: 'This promo code has reached its usage limit' };
  }

  if (subtotal < promo.minOrderAmount) {
    return {
      valid: false,
      error: `Minimum order of ${formatCurrency(promo.minOrderAmount)} required`,
    };
  }

  return { valid: true };
}
