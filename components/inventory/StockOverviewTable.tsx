'use client';

import React, { useMemo, useState } from 'react';
import { Search, Plus } from 'lucide-react';
import { StockLocation } from '@/types';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Pagination } from '@/components/ui/Pagination';
import { usePagination } from '@/hooks/use-pagination';
import { INVENTORY_LAYERS } from '@/lib/inventory-labels';
import { formatCurrency } from '@/lib/pricing-engine';
import { variantCatalogPrice, variantWholesalePrice } from '@/lib/variant-catalog-price';
import type {
  InventoryVariantItem,
  InventoryPoolFilter,
} from '@/app/(dashboard)/inventory/InventoryClientPage';

interface StockOverviewTableProps {
  variants: InventoryVariantItem[];
  poolFilter?: InventoryPoolFilter;
  onReceiveStock?: (variantId: string) => void;
}

function getPoolStock(v: InventoryVariantItem, pool: StockLocation) {
  if (pool === 'CENTRAL') return v.centralStock ?? 0;
  if (pool === 'RETAIL') return v.retailStock ?? 0;
  return v.wholesaleStock ?? 0;
}

export function StockOverviewTable({
  variants,
  poolFilter = 'ALL',
  onReceiveStock,
}: StockOverviewTableProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const showAllPools = poolFilter === 'ALL';

  const filteredVariants = useMemo(() => {
    return variants
      .filter((v) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase().trim();
        return (
          v.product.name.toLowerCase().includes(q) ||
          v.sku.toLowerCase().includes(q) ||
          v.barcode.toLowerCase().includes(q) ||
          v.product.brand.name.toLowerCase().includes(q) ||
          v.product.category.name.toLowerCase().includes(q) ||
          v.color.toLowerCase().includes(q) ||
          v.size.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (showAllPools) return b.stockQuantity - a.stockQuantity;
        return getPoolStock(b, poolFilter) - getPoolStock(a, poolFilter);
      });
  }, [variants, searchQuery, poolFilter, showAllPools]);

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    totalItems,
    totalPages,
    paginatedItems: paginatedVariants,
  } = usePagination(filteredVariants, { initialPageSize: 20 });

  const summaryTotal = useMemo(() => {
    if (showAllPools) {
      return filteredVariants.reduce((sum, v) => sum + v.stockQuantity, 0);
    }
    return filteredVariants.reduce((sum, v) => sum + getPoolStock(v, poolFilter), 0);
  }, [filteredVariants, poolFilter, showAllPools]);

  const poolConfig = showAllPools ? null : INVENTORY_LAYERS[poolFilter];
  const splitProductSpec = !showAllPools;
  const showPoolPrice = poolFilter === 'WHOLESALE' || poolFilter === 'RETAIL';
  const emptyColSpan =
    (showAllPools ? 6 : splitProductSpec ? 4 : 3) +
    (showPoolPrice ? 1 : 0) +
    (onReceiveStock ? 1 : 0);

  return (
    <Card className="overflow-hidden">
      <div className="p-4 border-b border-border space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-sm text-text-primary shrink-0">
              {showAllPools ? 'All inventory pools' : poolConfig!.label}
            </h2>
            <p className="text-2xs text-text-tertiary mt-0.5">
              {summaryTotal.toLocaleString()} units
              {showAllPools ? ' total' : ' in this pool'} · {filteredVariants.length} variants
            </p>
          </div>

          <div className="flex items-center gap-3 flex-1 max-w-md sm:justify-end">
            <div className="relative w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-tertiary pointer-events-none" />
              <input aria-label="Search stock"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by product, SKU, barcode..."
                className="w-full bg-surface border border-border pl-9 pr-3 py-1.5 rounded-sm text-xs text-text-primary placeholder:text-text-tertiary outline-none transition-colors focus:border-accent"
              />
            </div>
            <span className="text-xs text-text-secondary whitespace-nowrap shrink-0">
              {filteredVariants.length} SKUs
            </span>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="data-table w-full text-sm text-left">
          <thead className="bg-canvas text-text-secondary text-xs border-b border-border">
            <tr>
              <th className="py-2.5 px-4 font-medium">SKU / Barcode</th>
              {splitProductSpec ? (
                <>
                  <th className="py-2.5 px-4 font-medium">Product</th>
                  <th className="py-2.5 px-4 font-medium">Spec</th>
                </>
              ) : (
                <th className="py-2.5 px-4 font-medium">Product &amp; Spec</th>
              )}
              {showAllPools ? (
                <>
                  <th className="py-2.5 px-4 font-medium text-center">
                    <ColumnHeader layer="CENTRAL" />
                  </th>
                  <th className="py-2.5 px-4 font-medium text-center">
                    <ColumnHeader layer="RETAIL" />
                  </th>
                  <th className="py-2.5 px-4 font-medium text-center">
                    <ColumnHeader layer="WHOLESALE" />
                  </th>
                  <th className="py-2.5 px-4 font-medium text-right font-semibold">Total</th>
                </>
              ) : (
                <th className="py-2.5 px-4 font-medium text-center">
                  <span className={poolConfig!.colorClass}>{poolConfig!.shortLabel}</span>
                </th>
              )}
              {showPoolPrice && (
                <th className="py-2.5 px-4 font-medium text-right">
                  {poolFilter === 'WHOLESALE' ? 'Wholesale price' : 'Retail price'}
                </th>
              )}
              {onReceiveStock && (
                <th className="py-2.5 px-4 font-medium text-center">Stock</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filteredVariants.length === 0 ? (
              <tr>
                <td colSpan={emptyColSpan} className="py-8 text-center text-xs text-text-tertiary">
                  {variants.length === 0
                    ? 'No product variants defined yet. Add products first, then receive stock here.'
                    : `No items found matching "${searchQuery}"`}
                </td>
              </tr>
            ) : (
              paginatedVariants.map((v) => {
                const poolStock = showAllPools ? 0 : getPoolStock(v, poolFilter);
                const isLow = showAllPools
                  ? v.stockQuantity <= v.reorderPoint
                  : poolStock <= v.reorderPoint;

                return (
                  <tr key={v.id} className="hover:bg-surface-hover transition-colors">
                    <td data-label="SKU / Barcode" className="py-2.5 px-4 font-mono text-xs text-text-secondary">
                      <div className="font-semibold text-text-primary">{v.sku}</div>
                      <div className="text-text-tertiary">{v.barcode}</div>
                    </td>
                    {splitProductSpec ? (
                      <>
                        <td data-label="Product" className="py-2.5 px-4 font-medium text-text-primary">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span>{v.product.name}</span>
                            {v.product.sourceType === 'PURCHASED' && (
                              <Badge variant="success">Purchased</Badge>
                            )}
                          </div>
                        </td>
                        <td data-label="Spec" className="py-2.5 px-4 text-text-primary">
                          <div className="font-medium">{v.color} / {v.size}</div>
                          <div className="text-2xs text-text-secondary font-normal">
                            {v.product.brand.name} • {v.product.category.name}
                          </div>
                        </td>
                      </>
                    ) : (
                      <td data-label="Product & Spec" className="py-2.5 px-4 font-medium text-text-primary">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span>{v.product.name}</span>
                          {v.product.sourceType === 'PURCHASED' && (
                            <Badge variant="success">Purchased</Badge>
                          )}
                        </div>
                        <div className="text-2xs text-text-secondary font-normal">
                          {v.product.brand.name} • {v.product.category.name} ({v.color}/{v.size})
                        </div>
                      </td>
                    )}
                    {showAllPools ? (
                      <>
                        <td data-label="Central" className="py-2.5 px-4 text-center tabular-nums font-medium text-central">
                          {v.centralStock ?? 0} pcs
                        </td>
                        <td data-label="Retail" className="py-2.5 px-4 text-center tabular-nums font-medium text-retail">
                          {v.retailStock ?? 0} pcs
                        </td>
                        <td data-label="Wholesale" className="py-2.5 px-4 text-center tabular-nums font-medium text-wholesale">
                          {v.wholesaleStock ?? 0} pcs
                        </td>
                        <td data-label="Total" className="py-2.5 px-4 text-right">
                          <Badge
                            variant={v.stockQuantity === 0 ? 'danger' : isLow ? 'warning' : 'success'}
                          >
                            {v.stockQuantity} total
                          </Badge>
                        </td>
                      </>
                    ) : (
                      <td data-label={poolConfig!.shortLabel} className="py-2.5 px-4 text-center">
                        <Badge
                          variant={poolStock === 0 ? 'danger' : isLow ? 'warning' : 'success'}
                          className="tabular-nums"
                        >
                          {poolStock} pcs
                        </Badge>
                      </td>
                    )}
                    {showPoolPrice && (
                      <td data-label={poolFilter === 'WHOLESALE' ? 'Wholesale price' : 'Retail price'} className="py-2.5 px-4 text-right tabular-nums font-medium text-text-primary">
                        {formatCurrency(
                          poolFilter === 'WHOLESALE'
                            ? variantWholesalePrice({
                                wholesalePrice: v.wholesalePrice ?? 0,
                                retailPrice: v.retailPrice ?? 0,
                                costPrice: v.costPrice ?? 0,
                              })
                            : variantCatalogPrice({
                                retailPrice: v.retailPrice ?? 0,
                                costPrice: v.costPrice ?? 0,
                              })
                        )}
                      </td>
                    )}
                    {onReceiveStock && (
                      <td data-label="" data-cell="actions" className="py-2.5 px-4 text-center">
                        <Button
                          variant="secondary"
                          size="sm"
                          className="h-9 px-3 text-xs"
                          onClick={() => onReceiveStock(v.id)}
                        >
                          <Plus className="w-3 h-3" /> Receive
                        </Button>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <Pagination
        currentPage={currentPage}
        totalPages={totalPages}
        totalItems={totalItems}
        pageSize={pageSize}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
        itemLabel="SKUs"
      />
    </Card>
  );
}

function ColumnHeader({ layer }: { layer: StockLocation }) {
  const config = INVENTORY_LAYERS[layer];

  return (
    <div className="inline-flex flex-col items-center gap-0.5">
      <span className={config.colorClass}>{config.shortLabel}</span>
    </div>
  );
}
