/**
 * Weighted average cost after a delivery:
 *   (stock on hand × current cost + received qty × delivery cost) ÷ (on hand + received).
 * If nothing is on hand (or the current cost is unknown), the delivery cost is used as is.
 * Rounded to cents. Only future sales use the new cost; saved sales keep theirs.
 */
export function weightedAverageCost(
  onHand: number,
  currentCost: number,
  receivedQty: number,
  deliveryCost: number
): number {
  const held = Number.isFinite(onHand) && onHand > 0 ? onHand : 0;
  const cost = Number.isFinite(currentCost) && currentCost > 0 ? currentCost : 0;
  if (held === 0 || cost === 0 || !(receivedQty > 0)) return round2(deliveryCost);
  return round2((held * cost + receivedQty * deliveryCost) / (held + receivedQty));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
