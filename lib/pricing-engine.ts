import { PricingTierEval } from '@/types';

export interface TierRule {
  minQuantity: number;
  maxQuantity: number | null;
  tierPrice: number;
}

/**
 * Calculates effective unit price based on ordered quantity and defined pricing tiers.
 * Example rule: 1-4 units = $10,000, 5-9 units = $9,500, 10+ units = $9,000
 */
export function calculateWholesaleTierPrice(
  baseWholesalePrice: number,
  quantity: number,
  tiers: TierRule[] = []
): PricingTierEval {
  if (!tiers || tiers.length === 0) {
    return {
      originalPrice: baseWholesalePrice,
      effectivePrice: baseWholesalePrice,
      appliedTier: null,
      savingsPerUnit: 0,
    };
  }

  // Sort tiers by minQuantity ascending
  const sortedTiers = [...tiers].sort((a, b) => a.minQuantity - b.minQuantity);

  let matchedTier: TierRule | null = null;
  for (const tier of sortedTiers) {
    if (quantity >= tier.minQuantity) {
      if (tier.maxQuantity === null || quantity <= tier.maxQuantity) {
        matchedTier = tier;
      }
    }
  }

  if (matchedTier) {
    const savings = baseWholesalePrice - matchedTier.tierPrice;
    return {
      originalPrice: baseWholesalePrice,
      effectivePrice: matchedTier.tierPrice,
      appliedTier: matchedTier,
      savingsPerUnit: savings > 0 ? savings : 0,
    };
  }

  return {
    originalPrice: baseWholesalePrice,
    effectivePrice: baseWholesalePrice,
    appliedTier: null,
    savingsPerUnit: 0,
  };
}

/**
 * Formats currency values (LKR / Rs. or USD)
 */
export function formatCurrency(amount: number | null | undefined, currency: string = 'Rs.'): string {
  const numericAmount = typeof amount === 'number' && !isNaN(amount) ? amount : (Number(amount) || 0);
  return `${currency} ${numericAmount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
