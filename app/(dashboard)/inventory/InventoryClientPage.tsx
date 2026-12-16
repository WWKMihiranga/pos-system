'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { hasPermission } from '@/lib/permissions';
import { useAppRole } from '@/hooks/use-app-role';
import {
  AlertTriangle,
  ArrowRightLeft,
  Factory,
  Warehouse,
  ShoppingCart,
  Building2,
  LayoutGrid,
} from 'lucide-react';
import { StockLocation } from '@/types';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatCard } from '@/components/ui/StatCard';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { StockOverviewTable } from '@/components/inventory/StockOverviewTable';
import { INVENTORY_LAYERS } from '@/lib/inventory-labels';
import { cn } from '@/lib/utils';

export type InventoryPoolFilter = 'ALL' | StockLocation;

const POOL_STAT_CARDS: Array<{ id: StockLocation; label: string; icon: typeof Warehouse }> = [
  { id: 'CENTRAL', label: 'Product Inventory', icon: Warehouse },
  { id: 'RETAIL', label: 'Retail Inventory', icon: ShoppingCart },
  { id: 'WHOLESALE', label: 'Wholesale Inventory', icon: Building2 },
];

const VIEW_FILTERS: Array<{ id: InventoryPoolFilter; label: string; icon: typeof Warehouse }> = [
  { id: 'ALL', label: 'All', icon: LayoutGrid },
  ...POOL_STAT_CARDS,
];

export interface InventoryVariantItem {
  id: string;
  sku: string;
  barcode: string;
  color: string;
  size: string;
  stockQuantity: number;
  centralStock?: number;
  retailStock?: number;
  wholesaleStock?: number;
  retailPrice?: number;
  wholesalePrice?: number;
  costPrice?: number;
  reorderPoint: number;
  product: {
    name: string;
    sourceType?: string;
    category: { name: string };
    brand: { name: string };
  };
}

interface InventoryClientPageProps {
  initialVariants: InventoryVariantItem[];
}

export function InventoryClientPage({ initialVariants }: InventoryClientPageProps) {
  const searchParams = useSearchParams();
  const { role, isLoading: roleLoading } = useAppRole();

  const poolScopeLocked: StockLocation | null =
    role && !roleLoading
      ? hasPermission(role, 'canManageInventory')
        ? null
        : hasPermission(role, 'canViewRetailInventory')
        ? 'RETAIL'
        : hasPermission(role, 'canViewWholesaleInventory')
        ? 'WHOLESALE'
        : null
      : null;
  const retailOnly = poolScopeLocked === 'RETAIL';
  const wholesaleOnly = poolScopeLocked === 'WHOLESALE';
  const poolLocked = poolScopeLocked !== null;

  const [variants] = useState<InventoryVariantItem[]>(initialVariants);

  const [poolFilter, setPoolFilter] = useState<InventoryPoolFilter>(() => {
    if (poolScopeLocked) return poolScopeLocked;
    const pool = searchParams?.get('pool');
    if (pool === 'RETAIL' || pool === 'WHOLESALE' || pool === 'CENTRAL') return pool;
    return 'ALL';
  });

  useEffect(() => {
    if (poolScopeLocked) {
      setPoolFilter(poolScopeLocked);
    }
  }, [poolScopeLocked]);

  const totals = useMemo(() => {
    return variants.reduce(
      (acc, v) => ({
        central: acc.central + (v.centralStock || 0),
        retail: acc.retail + (v.retailStock || 0),
        wholesale: acc.wholesale + (v.wholesaleStock || 0),
      }),
      { central: 0, retail: 0, wholesale: 0 }
    );
  }, [variants]);

  const lowStockItems = useMemo(() => {
    if (retailOnly) {
      return variants.filter((v) => (v.retailStock ?? 0) <= v.reorderPoint && (v.retailStock ?? 0) > 0);
    }
    if (wholesaleOnly) {
      return variants.filter((v) => (v.wholesaleStock ?? 0) <= v.reorderPoint && (v.wholesaleStock ?? 0) > 0);
    }
    return variants.filter((v) => v.stockQuantity <= v.reorderPoint);
  }, [variants, retailOnly, wholesaleOnly]);

  if (roleLoading || !role) {
    return (
      <div className="p-6 text-sm text-text-secondary">Loading inventory...</div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={
          retailOnly ? 'Retail Inventory' : wholesaleOnly ? 'Wholesale Inventory' : 'Product Inventory'
        }
        subtitle={
          retailOnly
            ? 'Store stock available for retail POS sales'
            : wholesaleOnly
            ? 'Dealer stock available for wholesale POS orders'
            : 'View stock levels and move units between pools via transfers and production'
        }
        actions={
          !poolLocked ? (
            <div className="flex items-center gap-2">
              <Link href="/inventory/transfers">
                <Button variant="secondary" size="sm">
                  <ArrowRightLeft className="w-4 h-4" /> Transfer Stock
                </Button>
              </Link>
              <Link href="/inventory/production">
                <Button size="sm">
                  <Factory className="w-4 h-4" /> Production Lines
                </Button>
              </Link>
            </div>
          ) : undefined
        }
      />

      {!poolLocked && (
        <Card className="p-4 bg-accent-soft border-accent-soft-border">
          <p className="text-xs text-text-secondary">
            <span className="font-semibold text-text-primary">Products &amp; Variants</span> is for defining the catalog only.
            Stock increases from production completion, purchase order receipts, and transfers.
          </p>
        </Card>
      )}

      {poolLocked ? (
        <StatCard
          label={retailOnly ? 'Retail store stock' : 'Wholesale dealer stock'}
          value={`${(retailOnly ? totals.retail : totals.wholesale).toLocaleString()} units`}
          subValue={INVENTORY_LAYERS[poolScopeLocked!].description}
          icon={retailOnly ? ShoppingCart : Building2}
          tone={retailOnly ? 'success' : 'neutral'}
        />
      ) : (
        <>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-text-primary uppercase tracking-wide">
                Stock pools
              </h2>
              <span className="text-2xs text-text-tertiary">Live units across all defined product variants</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {POOL_STAT_CARDS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPoolFilter(id)}
                  className={cn(
                    'text-left rounded-md transition-colors',
                    poolFilter === id && 'ring-2 ring-accent ring-offset-2 ring-offset-canvas'
                  )}
                >
                  <StatCard
                    label={label}
                    value={`${(id === 'CENTRAL' ? totals.central : id === 'RETAIL' ? totals.retail : totals.wholesale).toLocaleString()} units`}
                    subValue={INVENTORY_LAYERS[id].description}
                    icon={Icon}
                    tone={id === 'CENTRAL' ? 'accent' : id === 'RETAIL' ? 'success' : 'neutral'}
                    className="h-full"
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5 border-b border-border pb-3 overflow-x-auto">
            {VIEW_FILTERS.map(({ id, label, icon: Icon }) => {
              const isActive = poolFilter === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPoolFilter(id)}
                  className={cn(
                    'px-3.5 py-2 rounded-sm font-medium text-xs flex items-center gap-1.5 whitespace-nowrap transition-colors border',
                    isActive
                      ? 'bg-accent text-white border-accent'
                      : 'bg-surface text-text-secondary border-border hover:text-text-primary'
                  )}
                >
                  <Icon className="w-3.5 h-3.5" /> {label}
                </button>
              );
            })}
          </div>
        </>
      )}

      {lowStockItems.length > 0 && (
        <Card className="border-danger-soft-border p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-sm text-danger flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" /> Reorder needed
            </h2>
            <span className="text-xs text-text-tertiary">
              {retailOnly
                ? 'Low retail store stock'
                : wholesaleOnly
                ? 'Low wholesale dealer stock'
                : 'Below reorder threshold (total across all pools)'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {lowStockItems.map((v) => (
              <div
                key={v.id}
                className="bg-danger-soft border border-danger-soft-border p-2.5 rounded-sm flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <h4 className="font-medium text-xs text-text-primary truncate">{v.product.name}</h4>
                  <p className="text-2xs text-text-secondary">
                    {v.color} / {v.size} • <span className="font-mono">{v.sku}</span>
                  </p>
                  {!poolLocked && (
                    <p className="text-3xs text-text-tertiary mt-0.5">
                      Central {v.centralStock ?? 0} · Retail {v.retailStock ?? 0} · Wholesale {v.wholesaleStock ?? 0}
                    </p>
                  )}
                </div>
                <Badge variant="danger" className="shrink-0">
                  {retailOnly
                    ? v.retailStock ?? 0
                    : wholesaleOnly
                    ? v.wholesaleStock ?? 0
                    : v.stockQuantity}{' '}
                  {retailOnly ? 'in store' : wholesaleOnly ? 'wholesale' : 'total'}
                </Badge>
              </div>
            ))}
          </div>
        </Card>
      )}

      <StockOverviewTable variants={variants} poolFilter={poolFilter} />
    </div>
  );
}
