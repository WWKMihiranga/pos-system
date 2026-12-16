'use client';

import React, { useEffect, useState } from 'react';
import { Check, Minus, Package, Plus, AlertCircle } from 'lucide-react';
import { CartItem } from '@/types';
import { formatCurrency } from '@/lib/pricing-engine';
import { variantCatalogPrice, variantWholesalePrice } from '@/lib/variant-catalog-price';
import { ResponsiveDialog } from '@/components/ui/ResponsiveDialog';
import { Button } from '@/components/ui/Button';
import { ProductThumb } from '@/components/ui/ProductThumb';
import { cn } from '@/lib/utils';

interface ProductWithVariants {
  id: string;
  name: string;
  category: { name: string };
  brand: { name: string };
  imageUrl?: string | null;
  variants: Array<{
    id: string;
    sku: string;
    barcode: string;
    color: string;
    size: string;
    stockQuantity: number;
    retailPrice: number;
    wholesalePrice: number;
    costPrice: number;
    imageUrl?: string | null;
  }>;
}

interface VariantSelectorModalProps {
  product: ProductWithVariants | null;
  mode: 'RETAIL' | 'WHOLESALE';
  onClose: () => void;
  onAddToCart: (item: CartItem) => void;
}

export function VariantSelectorModal({
  product,
  mode,
  onClose,
  onAddToCart,
}: VariantSelectorModalProps) {
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [quantity, setQuantity] = useState<number>(1);
  const [quantityInput, setQuantityInput] = useState<string>('1');

  useEffect(() => {
    if (!product) return;
    const firstInStock = product.variants.find((v) => v.stockQuantity > 0);
    setSelectedVariantId(firstInStock ? firstInStock.id : '');
    setQuantity(1);
    setQuantityInput('1');
  }, [product?.id]);

  if (!product) return null;

  const inStockVariants = product.variants.filter((v) => v.stockQuantity > 0);
  const activeVariant = product.variants.find(
    (v) => v.id === selectedVariantId && v.stockQuantity > 0
  );
  const displayImageUrl = activeVariant?.imageUrl ?? product.imageUrl ?? null;
  const maxStock = activeVariant ? activeVariant.stockQuantity : 0;
  const activeUnitPrice = activeVariant
    ? mode === 'WHOLESALE'
      ? variantWholesalePrice(activeVariant)
      : variantCatalogPrice(activeVariant)
    : 0;

  const handleSelectVariant = (variantId: string) => {
    const target = product.variants.find((v) => v.id === variantId);
    if (!target || target.stockQuantity <= 0) return;
    setSelectedVariantId(variantId);
    const targetMax = target.stockQuantity;
    const nextQty = Math.min(targetMax, Math.max(1, quantity));
    setQuantity(nextQty);
    setQuantityInput(String(nextQty));
  };

  const handleQuantityInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawVal = e.target.value;
    if (rawVal === '') {
      setQuantityInput('');
      return;
    }
    const parsed = parseInt(rawVal, 10);
    if (isNaN(parsed)) {
      setQuantity(1);
      setQuantityInput('1');
      return;
    }
    // Prevent entering quantity higher than stock
    if (maxStock > 0 && parsed > maxStock) {
      setQuantity(maxStock);
      setQuantityInput(String(maxStock));
    } else if (parsed < 1) {
      setQuantity(1);
      setQuantityInput('1');
    } else {
      setQuantity(parsed);
      setQuantityInput(String(parsed));
    }
  };

  const handleQuantityInputBlur = () => {
    const parsed = parseInt(quantityInput, 10);
    if (isNaN(parsed) || parsed < 1) {
      setQuantity(1);
      setQuantityInput('1');
    } else if (maxStock > 0 && parsed > maxStock) {
      setQuantity(maxStock);
      setQuantityInput(String(maxStock));
    } else {
      setQuantity(parsed);
      setQuantityInput(String(parsed));
    }
  };

  const handleDecrement = () => {
    if (quantity <= 1) return;
    const next = quantity - 1;
    setQuantity(next);
    setQuantityInput(String(next));
  };

  const handleIncrement = () => {
    if (maxStock > 0 && quantity >= maxStock) return;
    const next = quantity + 1;
    setQuantity(next);
    setQuantityInput(String(next));
  };

  const handleConfirm = () => {
    if (!activeVariant || activeVariant.stockQuantity <= 0) return;

    const safeQty = Math.min(
      activeVariant.stockQuantity,
      Math.max(1, parseInt(quantityInput, 10) || quantity || 1)
    );

    onAddToCart({
      variantId: activeVariant.id,
      productId: product.id,
      productName: product.name,
      sku: activeVariant.sku,
      barcode: activeVariant.barcode,
      color: activeVariant.color,
      size: activeVariant.size,
      retailPrice: activeVariant.retailPrice,
      wholesalePrice: activeVariant.wholesalePrice,
      effectiveUnitPrice: activeUnitPrice,
      costPrice: activeVariant.costPrice,
      quantity: safeQty,
      stockQuantity: activeVariant.stockQuantity,
      discount: 0,
      imageUrl: displayImageUrl || undefined,
    });

    onClose();
  };

  const lineTotal = activeUnitPrice * (parseInt(quantityInput, 10) || quantity || 1);
  const stepBtn =
    'flex size-12 items-center justify-center rounded-md border border-border-strong bg-surface text-text-primary transition-colors hover:bg-chrome-50 active:bg-chrome-100 disabled:cursor-not-allowed disabled:opacity-40';

  return (
    <ResponsiveDialog
      open
      onOpenChange={(next) => !next && onClose()}
      size="md"
      title={product.name}
      description={`${product.brand.name} • ${product.category.name}`}
      leading={
        <ProductThumb
          categoryName={product.category.name}
          imageUrl={displayImageUrl}
          alt={product.name}
          className="size-14 shrink-0 overflow-hidden rounded-md"
          iconClassName="size-6"
        />
      }
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} className="max-md:hidden">
            Cancel
          </Button>
          <Button
            type="button"
            size="lg"
            onClick={handleConfirm}
            disabled={!activeVariant || activeVariant.stockQuantity <= 0}
            className="md:min-w-56"
          >
            <Package aria-hidden className="size-5 text-chrome-300" />
            <span>Add to cart</span>
            {activeVariant && (
              <span className="ml-1 border-l border-white/25 pl-2.5 tabular-nums">{formatCurrency(lineTotal)}</span>
            )}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {inStockVariants.length === 0 && (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-md border border-danger-soft-border bg-danger-soft p-3.5 text-sm font-medium text-danger"
          >
            <AlertCircle aria-hidden className="size-4.5 shrink-0" />
            <span>All variants of this product are currently out of stock.</span>
          </div>
        )}

        {/* Variant choice */}
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-text-secondary">Color &amp; size</legend>
          <div className="grid grid-cols-2 gap-2.5">
            {product.variants.map((v) => {
              const isOut = v.stockQuantity <= 0;
              const isSelected = v.id === selectedVariantId && !isOut;
              const isLow = !isOut && v.stockQuantity < 5;
              const price = mode === 'WHOLESALE' ? variantWholesalePrice(v) : variantCatalogPrice(v);

              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => handleSelectVariant(v.id)}
                  disabled={isOut}
                  aria-pressed={isSelected}
                  className={cn(
                    'relative flex min-h-24 flex-col justify-between rounded-lg border p-3 text-left transition-[border-color,box-shadow,background-color] duration-150',
                    isOut
                      ? 'cursor-not-allowed border-dashed border-border bg-canvas text-text-tertiary'
                      : isSelected
                      ? 'border-ink bg-surface ring-2 ring-ink'
                      : 'border-border bg-surface hover:border-chrome-400 active:bg-chrome-50'
                  )}
                >
                  <span className="flex w-full items-start justify-between gap-2">
                    <span
                      className={cn(
                        'text-[0.9375rem] leading-snug font-semibold',
                        isOut ? 'text-text-tertiary line-through decoration-1' : 'text-text-primary'
                      )}
                    >
                      {v.color} / {v.size}
                    </span>
                    {isSelected && (
                      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-ink">
                        <Check aria-hidden className="size-3.5 text-white" strokeWidth={3} />
                      </span>
                    )}
                  </span>
                  <span className="mt-2 block text-[0.9375rem] font-bold tabular-nums text-ink">
                    {formatCurrency(price)}
                  </span>
                  <span className="mt-1 flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        'text-xs font-semibold',
                        isOut || isLow
                          ? cn(
                              'rounded-sm border px-1.5 text-text-primary',
                              isOut ? 'border-danger-soft-border bg-danger-soft' : 'border-warn-border bg-warn-soft'
                            )
                          : 'text-text-secondary'
                      )}
                    >
                      {isOut ? 'Out of stock' : `${v.stockQuantity} in stock`}
                    </span>
                  </span>
                  <span className="mt-1 truncate font-mono text-3xs text-text-tertiary">{v.sku}</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Quantity */}
        {activeVariant && (
          <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-chrome-50 p-3.5">
            <div>
              <span className="block text-sm font-medium text-text-primary">Quantity</span>
              <span className="text-xs text-text-secondary">Available: {maxStock} in stock</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDecrement}
                disabled={quantity <= 1}
                aria-label="Decrease quantity"
                className={stepBtn}
              >
                <Minus aria-hidden className="size-5" />
              </button>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={maxStock}
                value={quantityInput}
                onChange={handleQuantityInputChange}
                onBlur={handleQuantityInputBlur}
                aria-label="Quantity"
                className="h-12 w-16 rounded-md border border-border-strong bg-surface text-center text-lg font-bold tabular-nums text-text-primary outline-none focus:border-ink focus:ring-3 focus:ring-ink/10"
              />
              <button
                type="button"
                onClick={handleIncrement}
                disabled={quantity >= maxStock}
                aria-label="Increase quantity"
                className={stepBtn}
              >
                <Plus aria-hidden className="size-5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </ResponsiveDialog>
  );
}
