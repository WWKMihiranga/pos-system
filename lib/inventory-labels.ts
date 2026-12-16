import { StockLocation } from '@/types';

export type InventoryLayer = 'MATERIAL' | StockLocation;

export const INVENTORY_LAYERS = {
  MATERIAL: {
    id: 'MATERIAL' as const,
    shortLabel: 'Raw Materials',
    label: 'Raw Material Inventory',
    description: 'Inputs consumed on production lines (shells, liners, visors, etc.)',
    step: 1,
    colorClass: 'text-text-primary',
    bgClass: 'bg-surface border-border border-l-[3px] border-l-border-strong',
    dotClass: 'bg-text-secondary',
  },
  CENTRAL: {
    id: 'CENTRAL' as const,
    shortLabel: 'Product Inventory',
    label: 'Product Inventory (Central Warehouse)',
    description: 'Finished goods after production — source pool for retail & wholesale transfers',
    step: 2,
    colorClass: 'text-central',
    bgClass: 'bg-surface border-border border-l-[3px] border-l-central',
    dotClass: 'bg-central',
  },
  RETAIL: {
    id: 'RETAIL' as const,
    shortLabel: 'Retail Inventory',
    label: 'Retail Store Inventory',
    description: 'Units allocated for walk-in retail POS sales',
    step: 3,
    colorClass: 'text-retail',
    bgClass: 'bg-surface border-border border-l-[3px] border-l-retail',
    dotClass: 'bg-retail',
  },
  WHOLESALE: {
    id: 'WHOLESALE' as const,
    shortLabel: 'Wholesale Inventory',
    label: 'Wholesale Dealer Inventory',
    description: 'Units allocated for dealer bulk orders via wholesale POS',
    step: 3,
    colorClass: 'text-wholesale',
    bgClass: 'bg-surface border-border border-l-[3px] border-l-wholesale',
    dotClass: 'bg-wholesale',
  },
} as const;

export function getInventoryLayer(id: InventoryLayer) {
  return INVENTORY_LAYERS[id];
}

export function getStockLocationLabel(location: StockLocation) {
  return INVENTORY_LAYERS[location].shortLabel;
}

export function getStockLocationFullLabel(location: StockLocation) {
  return INVENTORY_LAYERS[location].label;
}

export const INVENTORY_FLOW_STEPS = [
  { layer: 'MATERIAL' as const, action: 'Select materials' },
  { layer: 'CENTRAL' as const, action: 'Production output' },
  { layer: 'RETAIL' as const, action: 'Transfer to store' },
  { layer: 'WHOLESALE' as const, action: 'Transfer to dealers' },
];
