'use client';

import React, { useEffect, useState } from 'react';
import { X, Check, Package, AlertCircle } from 'lucide-react';
import { CartItem } from '@/types';
import { formatCurrency } from '@/lib/pricing-engine';
import { variantCatalogPrice, variantWholesalePrice } from '@/lib/variant-catalog-price';
import { Badge } from '@/components/ui/Badge';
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

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-surface border border-border rounded-lg w-full max-w-xl overflow-hidden shadow-float">
        {/* Header */}
        <div className="p-4 border-b border-border flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <ProductThumb
              categoryName={product.category.name}
              imageUrl={displayImageUrl}
              alt={product.name}
              className="w-12 h-12 rounded-sm shrink-0"
              iconClassName="w-5 h-5"
            />
            <div className="min-w-0">
              <Badge variant="neutral">
                {product.brand.name} • {product.category.name}
              </Badge>
              <h2 className="text-base font-semibold text-text-primary mt-1.5 truncate">
                {product.name}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-sm hover:bg-surface-hover text-text-tertiary hover:text-text-primary flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          {inStockVariants.length === 0 && (
            <div className="p-3.5 rounded-md bg-danger-soft border border-danger/20 text-danger text-xs font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>All variants of this product are currently out of stock.</span>
            </div>
          )}

          {/* Variant Selection Grid */}
          <div>
            <label className="text-xs font-medium text-text-secondary block mb-2">
              Color &amp; size
            </label>
            <div className="grid grid-cols-2 gap-2">
              {product.variants.map((v) => {
                const isOut = v.stockQuantity <= 0;
                const isSelected = v.id === selectedVariantId && !isOut;
                const isLow = !isOut && v.stockQuantity < 5;
                const price =
                  mode === 'WHOLESALE'
                    ? variantWholesalePrice(v)
                    : variantCatalogPrice(v);

                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => handleSelectVariant(v.id)}
                    disabled={isOut}
                    className={cn(
                      'p-3 rounded-sm border text-left flex flex-col justify-between transition-colors',
                      isOut
                        ? 'border-border text-text-tertiary opacity-50 cursor-not-allowed bg-canvas'
                        : isSelected
                        ? 'bg-accent-soft border-accent ring-1 ring-accent'
                        : 'border-border hover:border-text-tertiary bg-surface'
                    )}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="font-medium text-sm text-text-primary">
                        {v.color} / {v.size}
                      </span>
                      {isSelected && <Check className="w-4 h-4 text-accent shrink-0" />}
                    </div>
                    <div className="text-2xs text-text-secondary flex items-center justify-between mt-2">
                      <span className="font-mono">{v.sku}</span>
                      <span
                        className={cn(
                          'font-medium',
                          isOut ? 'text-danger' : isLow ? 'text-accent' : 'text-success'
                        )}
                      >
                        {isOut ? 'Out of stock' : `${v.stockQuantity} in stock`}
                      </span>
                    </div>
                    <div className="mt-2 text-sm font-semibold text-text-primary tabular-nums">
                      {formatCurrency(price)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quantity Selector */}
          {activeVariant && (
            <div className="bg-canvas p-3.5 rounded-md border border-border space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-medium text-text-secondary block">Quantity</span>
                  <span className="text-2xs text-text-tertiary">
                    Available: {maxStock} in stock
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDecrement}
                    disabled={quantity <= 1}
                    className="w-8 h-8 rounded-sm border border-border hover:bg-surface-hover text-text-primary font-medium flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={maxStock}
                    value={quantityInput}
                    onChange={handleQuantityInputChange}
                    onBlur={handleQuantityInputBlur}
                    className="w-16 text-center font-semibold text-sm bg-surface border border-border text-text-primary rounded-sm py-1.5 outline-none focus:border-accent tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={handleIncrement}
                    disabled={quantity >= maxStock}
                    className="w-8 h-8 rounded-sm border border-border hover:bg-surface-hover text-text-primary font-medium flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Price Calculation Summary */}
              <div className="pt-2.5 border-t border-border flex items-center justify-between text-xs">
                <span className="text-text-secondary">Line total</span>
                <span className="text-base font-semibold text-text-primary tabular-nums">
                  {formatCurrency(activeUnitPrice * (parseInt(quantityInput, 10) || quantity || 1))}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-border flex items-center justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleConfirm}
            disabled={!activeVariant || activeVariant.stockQuantity <= 0}
          >
            <Package className="w-4 h-4" />
            Add to cart
          </Button>
        </div>
      </div>
    </div>
  );
}
