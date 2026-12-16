const COLOR_ABBREV: Record<string, string> = {
  black: 'BLK',
  white: 'WHT',
  red: 'RED',
  blue: 'BLU',
  green: 'GRN',
  yellow: 'YLW',
  orange: 'ORG',
  purple: 'PRP',
  grey: 'GRY',
  gray: 'GRY',
  silver: 'SLV',
  gold: 'GLD',
};

function alnumUpper(value: string, maxLen: number): string {
  const cleaned = value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!cleaned) return 'X'.repeat(maxLen);
  return cleaned.slice(0, maxLen);
}

function brandCode(brandName: string): string {
  return alnumUpper(brandName, 3);
}

function modelCode(productName: string, brandName?: string): string {
  let name = productName.trim();
  if (brandName) {
    const escaped = brandName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    name = name.replace(new RegExp(`^${escaped}\\s*`, 'i'), '').trim();
  }

  const compact = name.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (compact.length >= 2) {
    return alnumUpper(compact, 4);
  }

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0])
    .join('');
  return alnumUpper(initials || name, 4);
}

function colorCode(color: string): string {
  const trimmed = color.trim();
  if (!trimmed) return 'XXX';

  const single = trimmed.toLowerCase();
  if (COLOR_ABBREV[single]) {
    return COLOR_ABBREV[single];
  }

  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const fromWords = words
      .slice(0, 3)
      .map((word) => word[0])
      .join('');
    return alnumUpper(fromWords, 3);
  }

  return alnumUpper(trimmed, 3);
}

function sizeCode(size: string): string {
  const cleaned = size.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return cleaned.slice(0, 4) || 'OS';
}

/** Suggested SKU shape: BRD-MODEL-COL-SIZ (matches seeded catalog style). */
export function buildProductSku(parts: {
  brandName: string;
  productName: string;
  color?: string;
  size?: string;
}): string {
  return [
    brandCode(parts.brandName),
    modelCode(parts.productName, parts.brandName),
    colorCode(parts.color ?? ''),
    sizeCode(parts.size ?? ''),
  ].join('-');
}

export function uniqueSku(base: string, existing: Set<string>): string {
  const normalized = base.toUpperCase();
  if (!existing.has(normalized)) {
    return normalized;
  }
  let suffix = 2;
  while (existing.has(`${normalized}-${suffix}`)) {
    suffix += 1;
  }
  return `${normalized}-${suffix}`;
}
