'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { ShoppingCart, Trash2, Tag, CheckCircle, BadgePercent, X } from 'lucide-react';
import { CartItem, PaymentMethod } from '@/types';
import { productCatalogImageUrl } from '@/lib/product-catalog-image';
import { formatCurrency } from '@/lib/pricing-engine';
import { VariantSelectorModal } from '@/components/pos/VariantSelectorModal';
import { PaymentModal } from '@/components/pos/PaymentModal';
import { SaleCompleteConfirmationModal } from '@/components/pos/SaleCompleteConfirmationModal';
import type { ReceiptPreviewSale } from '@/components/pos/ReceiptPreview';
import { ThermalReceipt } from '@/components/print/ThermalReceipt';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { CashDrawerModal } from '@/components/pos/CashDrawerModal';
import {
  getCashDrawerData,
  getDrawerTotal,
  recordCashSale,
  refreshCashDrawerCache,
} from '@/lib/cash-drawer';
import { toast } from '@/lib/toast';
import {
  CartBar,
  CartSurface,
  CategoryChips,
  PosFlash,
  PosSearchField,
  ProductGrid,
  ProductTile,
  QtyStepper,
  useWideTill,
} from '@/components/pos/PosParts';
import type { PosCategoryOption } from '@/lib/pos-catalog';
import { loadPosCart, reconcilePosCartWithCatalog, savePosCart } from '@/lib/pos-cart-storage';

interface AppliedPromo {
  id: string;
  code: string;
  type: 'PERCENT' | 'FLAT';
  value: number;
  label: string;
}

interface ProductItem {
  id: string;
  name: string;
  categoryId: string;
  category: { id: string; name: string };
  brand: { name: string };
  defaultVariantId?: string | null;
  basePrice: number;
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

interface CustomerItem {
  id: string;
  name: string;
  phone?: string | null;
}

interface RetailPosTerminalProps {
  initialProducts: ProductItem[];
  customers: CustomerItem[];
  categories: PosCategoryOption[];
}

export function RetailPosTerminal({
  initialProducts,
  customers,
  categories: posCategories,
}: RetailPosTerminalProps) {
  const { data: session } = useSession();
  const cashierName = session?.user?.name?.trim() || 'Terminal Cashier';
  const [products, setProducts] = useState<ProductItem[]>(initialProducts);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartHydrated, setCartHydrated] = useState(false);
  const cartLoadedRef = useRef(false);
  const [cartDiscount, setCartDiscount] = useState<number>(0);
  const [promoCodeInput, setPromoCodeInput] = useState<string>('');
  const [appliedPromo, setAppliedPromo] = useState<AppliedPromo | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [isApplyingPromo, setIsApplyingPromo] = useState(false);

  const [activeModalProduct, setActiveModalProduct] = useState<ProductItem | null>(null);
  const [showPaymentModal, setShowPaymentModal] = useState<boolean>(false);
  const [retailCashShortfall, setRetailCashShortfall] = useState<number | null>(null);
  const [lastCompletedSale, setLastCompletedSale] = useState<any | null>(null);
  const [completedSalePreview, setCompletedSalePreview] = useState<ReceiptPreviewSale | null>(null);

  const [scanMessage, setScanMessage] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const isWide = useWideTill();

  // Barcode scan or SKU enter submit handler
  const handleBarcodeSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const query = searchQuery.trim();
    if (!query) return;

    let matchedProduct: ProductItem | undefined;
    let matchedVariant: ProductItem['variants'][0] | undefined;

    for (const prod of products) {
      const vMatch = prod.variants.find(
        (v) =>
          v.barcode === query ||
          v.sku.toLowerCase() === query.toLowerCase()
      );
      if (vMatch) {
        matchedProduct = prod;
        matchedVariant = vMatch;
        break;
      }
    }

    if (matchedProduct && matchedVariant) {
      if (matchedVariant.stockQuantity <= 0) {
        setScanMessage(`Out of stock: ${matchedProduct.name} (${matchedVariant.color}/${matchedVariant.size})`);
        setTimeout(() => setScanMessage(null), 3000);
        return;
      }

      handleAddToCart({
        productId: matchedProduct.id,
        variantId: matchedVariant.id,
        productName: matchedProduct.name,
        sku: matchedVariant.sku,
        barcode: matchedVariant.barcode,
        color: matchedVariant.color,
        size: matchedVariant.size,
        retailPrice: matchedVariant.retailPrice,
        wholesalePrice: matchedVariant.wholesalePrice,
        costPrice: matchedVariant.costPrice,
        effectiveUnitPrice: matchedVariant.retailPrice,
        stockQuantity: matchedVariant.stockQuantity,
        quantity: 1,
        discount: 0,
      });

      setScanMessage(`Scanned: ${matchedProduct.name} (${matchedVariant.color}/${matchedVariant.size})`);
      setTimeout(() => setScanMessage(null), 2500);
      setSearchQuery('');
    }
  };

  // Keyboard shortcut listener (F1 for retail, etc.)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F1') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (cartLoadedRef.current) return;
    cartLoadedRef.current = true;
    const variants = products.flatMap((p) => p.variants);
    setCart(reconcilePosCartWithCatalog(loadPosCart('RETAIL'), variants));
    setCartHydrated(true);
  }, [products]);

  useEffect(() => {
    if (!cartHydrated) return;
    savePosCart('RETAIL', cart);
  }, [cart, cartHydrated]);

  // Filter products by search and category
  const filteredProducts = products.filter((p) => {
    const matchesCategory =
      selectedCategory === 'ALL' || p.categoryId === selectedCategory;
    const matchesSearch =
      !searchQuery ||
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.brand.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.variants.some(
        (v) =>
          v.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
          v.barcode.includes(searchQuery)
      );
    return matchesCategory && matchesSearch;
  });

  const removePromo = () => {
    setAppliedPromo(null);
    setPromoError(null);
  };

  // Add item to cart
  const handleAddToCart = (itemToAdd: CartItem) => {
    setCart((prev) => {
      const existingIdx = prev.findIndex((i) => i.variantId === itemToAdd.variantId);
      if (existingIdx >= 0) {
        const updated = [...prev];
        const newQty = updated[existingIdx].quantity + itemToAdd.quantity;
        updated[existingIdx] = {
          ...updated[existingIdx],
          quantity: Math.min(itemToAdd.stockQuantity, newQty),
        };
        return updated;
      }
      return [...prev, itemToAdd];
    });
  };

  // Update item quantity
  const updateQuantity = (variantId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.variantId === variantId) {
            const newQty = item.quantity + delta;
            if (newQty <= 0) return null;
            return { ...item, quantity: Math.min(item.stockQuantity, newQty) };
          }
          return item;
        })
        .filter(Boolean) as CartItem[]
    );
  };

  // Remove item
  const removeItem = (variantId: string) => {
    setCart((prev) => prev.filter((i) => i.variantId !== variantId));
  };

  // Calculate totals
  const subtotal = cart.reduce((acc, item) => acc + item.effectiveUnitPrice * item.quantity, 0);
  const itemsDiscount = cart.reduce((acc, item) => acc + (item.discount || 0), 0);
  const promoDiscount = appliedPromo
    ? appliedPromo.type === 'PERCENT'
      ? subtotal * (appliedPromo.value / 100)
      : Math.min(appliedPromo.value, subtotal)
    : 0;
  const grandTotal = Math.max(0, subtotal - itemsDiscount - cartDiscount - promoDiscount);

  const handleApplyPromo = async () => {
    const code = promoCodeInput.trim().toUpperCase();
    if (!code || isApplyingPromo) return;

    setIsApplyingPromo(true);
    setPromoError(null);

    try {
      const res = await fetch('/api/promo-codes/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, subtotal }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        setPromoError(data.error || 'Invalid or expired promo code');
        return;
      }

      setAppliedPromo({
        id: data.promo.id,
        code: data.promo.code,
        type: data.promo.type,
        value: data.promo.value,
        label: data.promo.label,
      });
      setPromoCodeInput('');
    } catch {
      setPromoError('Could not validate promo code. Try again.');
    } finally {
      setIsApplyingPromo(false);
    }
  };

  // Complete Sale
  const handleCompleteSale = async (paymentData: {
    paymentMethod: PaymentMethod;
    paidAmount: number;
    balanceDue: number;
    notes?: string;
  }) => {
    const redeemedPromo = appliedPromo;
    const proposedInvoiceNumber = `INV-RET-${Date.now().toString().slice(-6)}`;
    // The server may save a different number if this one is taken; print what it saved.
    let invoiceNumber = proposedInvoiceNumber;
    let cashRecorded = false;
    let promoRedeemed = false;
    const cashToTray =
      paymentData.paymentMethod === 'CASH' ? Math.min(grandTotal, paymentData.paidAmount) : 0;
    const discountAmount = itemsDiscount + cartDiscount + promoDiscount;
    let savedCreatedAt = new Date();

    if (paymentData.paymentMethod === 'CASH') {
      const changeDue = Math.max(0, paymentData.paidAmount - grandTotal);
      if (changeDue > 0) {
        // Change must come from cash already in the retail tray; never top it up silently.
        try {
          await refreshCashDrawerCache();
        } catch (err) {
          toast.blocking(err instanceof Error ? err.message : 'Could not check the retail cash tray.');
          return;
        }
        const trayTotal = getDrawerTotal(getCashDrawerData('RETAIL'));
        if (changeDue > trayTotal + 0.001) {
          const shortfall = changeDue - trayTotal;
          toast.blocking(
            `Not enough cash in the Retail tray to give change. Tray has ${formatCurrency(trayTotal)}; change is ${formatCurrency(changeDue)}. Add at least ${formatCurrency(shortfall)} to the Retail tray, then complete the payment.`
          );
          setRetailCashShortfall(shortfall);
          return;
        }
      }
    }

    try {
      const res = await fetch('/api/sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoiceNumber: proposedInvoiceNumber,
          saleType: 'RETAIL',
          cashToTray,
          // Counted inside the sale on the server, so a limited code can't be overused.
          promoCode: redeemedPromo?.code,
          subtotal,
          discountAmount,
          taxAmount: 0,
          grandTotal,
          paidAmount: paymentData.paidAmount,
          balanceDue: paymentData.balanceDue,
          paymentMethod: paymentData.paymentMethod,
          notes: paymentData.notes,
          items: cart.map((i) => ({
            variantId: i.variantId,
            quantity: i.quantity,
            unitPrice: i.effectiveUnitPrice,
            costPrice: i.costPrice,
            discount: i.discount || 0,
            totalPrice: i.effectiveUnitPrice * i.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to record sale');
      }

      if (data.sale?.createdAt) {
        savedCreatedAt = new Date(data.sale.createdAt);
      }
      if (data.sale?.invoiceNumber) invoiceNumber = data.sale.invoiceNumber;
      cashRecorded = data.cashRecorded === true;
      promoRedeemed = data.promoRedeemed === true;
    } catch (err: any) {
      toast.blocking(err.message || 'Could not save sale to the ledger. Please try again.');
      return;
    }

    setProducts((prevProds) =>
      prevProds.map((prod) => ({
        ...prod,
        variants: prod.variants.map((v) => {
          const cartItem = cart.find((ci) => ci.variantId === v.id);
          if (cartItem) {
            return { ...v, stockQuantity: Math.max(0, v.stockQuantity - cartItem.quantity) };
          }
          return v;
        }),
      }))
    );

    const saleRecord = {
      invoiceNumber,
      saleType: 'RETAIL',
      createdAt: savedCreatedAt,
      items: cart.map((i) => ({
        productName: i.productName,
        color: i.color,
        size: i.size,
        quantity: i.quantity,
        unitPrice: i.effectiveUnitPrice,
        totalPrice: i.effectiveUnitPrice * i.quantity,
      })),
      subtotal,
      discountAmount,
      taxAmount: 0,
      grandTotal,
      paidAmount: paymentData.paidAmount,
      balanceDue: paymentData.balanceDue,
      paymentMethod: paymentData.paymentMethod,
      cashierName,
    };

    if (cashRecorded) {
      // Cash was credited to the retail tray together with the sale; just refresh the display.
      refreshCashDrawerCache().catch(() => undefined);
    } else if (paymentData.paymentMethod === 'CASH') {
      const netCashCollected = cashToTray;
      try {
        await recordCashSale(
          netCashCollected,
          'RETAIL',
          `Retail Invoice #${saleRecord.invoiceNumber}`
        );
      } catch (err) {
        console.error('Failed to record cash sale in drawer', err);
        toast.blocking(
          err instanceof Error
            ? err.message
            : 'Sale saved but cash drawer was not updated. Check Main Cash / retail tray.'
        );
      }
    }

    if (redeemedPromo && !promoRedeemed) {
      fetch('/api/promo-codes/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: redeemedPromo.code, subtotal }),
      }).catch(() => undefined);
    }

    setLastCompletedSale(saleRecord);
    setCompletedSalePreview(saleRecord);
    setShowPaymentModal(false);
    setCart([]);
    setCartDiscount(0);
    setAppliedPromo(null);
    setPromoCodeInput('');
    setPromoError(null);
  };

  const categoryChips: Array<{ id: string; name: string; icon?: string | null }> = [
    { id: 'ALL', name: 'All' },
    ...posCategories,
  ];

  const itemCount = cart.reduce((a, b) => a + b.quantity, 0);

  const openPayment = () => {
    setCartOpen(false);
    setShowPaymentModal(true);
  };

  const cartPanel = (
    <>
      {/* Cart header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex items-center gap-2.5">
          <ShoppingCart aria-hidden className="size-5 text-chrome-500" />
          <h2 className="font-display text-lg font-semibold tracking-wide text-ink">Cart</h2>
          <span className="rounded-full bg-chrome-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-text-secondary">
            {itemCount} items
          </span>
        </div>
        <div className="flex items-center gap-1">
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => setCart([])}
              className="flex h-10 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-text-secondary transition-colors hover:bg-chrome-100 hover:text-text-primary"
            >
              <Trash2 aria-hidden className="size-4 text-danger" />
              Clear
            </button>
          )}
          {!isWide && (
            <button
              type="button"
              onClick={() => setCartOpen(false)}
              aria-label="Close cart"
              className="flex size-10 items-center justify-center rounded-md text-text-secondary hover:bg-chrome-100"
            >
              <X aria-hidden className="size-5" />
            </button>
          )}
        </div>
      </div>

      {/* Cart lines */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
        {cart.length === 0 ? (
          <EmptyState
            icon={ShoppingCart}
            title="Cart is empty"
            description="Search or select a product to begin a sale."
          />
        ) : (
          <ul className="space-y-2">
            {cart.map((item) => (
              <li
                key={item.variantId}
                className="flex items-center gap-3 rounded-lg border border-border bg-surface p-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-text-primary">{item.productName}</p>
                  <p className="mt-0.5 truncate text-xs text-text-secondary">
                    {item.color} / {item.size}
                    <span className="text-text-tertiary"> · </span>
                    <span className="font-mono text-text-tertiary">{item.sku}</span>
                  </p>
                  <p className="mt-1 text-sm font-bold tabular-nums text-ink">
                    {formatCurrency(item.effectiveUnitPrice)}
                  </p>
                </div>
                <QtyStepper
                  value={item.quantity}
                  label={item.productName}
                  onDecrement={() => updateQuantity(item.variantId, -1)}
                  onIncrement={() => updateQuantity(item.variantId, 1)}
                  canIncrement={item.quantity < item.stockQuantity}
                />
                <button
                  type="button"
                  onClick={() => removeItem(item.variantId)}
                  aria-label={`Remove ${item.productName}`}
                  className="-mr-1 flex size-10 shrink-0 items-center justify-center rounded-md text-chrome-500 transition-colors hover:bg-chrome-100 hover:text-danger pointer-coarse:size-11"
                >
                  <Trash2 aria-hidden className="size-4.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Totals & checkout */}
      <div className="shrink-0 space-y-3 border-t border-border bg-chrome-50/60 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="space-y-1.5">
          {appliedPromo ? (
            <div className="flex items-center justify-between gap-2 rounded-md border border-ok-border bg-surface py-1 pr-1 pl-3">
              <span className="flex min-w-0 items-center gap-2 text-sm font-medium text-text-primary">
                <BadgePercent aria-hidden className="size-4 shrink-0 text-ok" />
                <span className="truncate">
                  {appliedPromo.code} · {appliedPromo.label}
                </span>
              </span>
              <button
                type="button"
                onClick={removePromo}
                aria-label="Remove promo code"
                className="flex size-9 shrink-0 items-center justify-center rounded-md text-text-secondary hover:bg-chrome-100"
              >
                <X aria-hidden className="size-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={promoCodeInput}
                onChange={(e) => {
                  setPromoCodeInput(e.target.value);
                  if (promoError) setPromoError(null);
                }}
                onKeyDown={(e) => e.key === 'Enter' && handleApplyPromo()}
                placeholder="Promo code"
                aria-label="Promo code"
                aria-invalid={promoError ? true : undefined}
                className="h-10 min-w-0 flex-1 rounded-md border border-border-strong bg-surface px-3 text-sm font-medium tracking-wide text-text-primary uppercase outline-none placeholder:normal-case placeholder:tracking-normal placeholder:text-text-tertiary focus:border-ink focus:ring-3 focus:ring-ink/10 aria-invalid:border-danger pointer-coarse:h-11"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={handleApplyPromo}
                disabled={!promoCodeInput.trim() || isApplyingPromo}
                className="h-10 pointer-coarse:h-11"
              >
                {isApplyingPromo ? 'Checking…' : 'Apply'}
              </Button>
            </div>
          )}
          {promoError && (
            <p role="alert" className="text-xs font-medium text-danger">
              {promoError}
            </p>
          )}
        </div>

        <dl className="space-y-1.5 text-sm">
          <div className="flex justify-between text-text-secondary">
            <dt>Subtotal</dt>
            <dd className="tabular-nums text-text-primary">{formatCurrency(subtotal)}</dd>
          </div>
          <div className="flex items-center justify-between text-text-secondary">
            <dt>
              <label htmlFor="retail-cart-discount" className="flex items-center gap-1.5">
                <Tag aria-hidden className="size-3.5" /> Discount
              </label>
            </dt>
            <dd>
              <input
                id="retail-cart-discount"
                type="number"
                inputMode="decimal"
                value={cartDiscount}
                onChange={(e) => setCartDiscount(parseFloat(e.target.value) || 0)}
                placeholder="Rs. 0"
                className="h-9 w-28 rounded-md border border-border-strong bg-surface px-2.5 text-right text-sm tabular-nums text-text-primary outline-none focus:border-ink focus:ring-3 focus:ring-ink/10 pointer-coarse:h-10"
              />
            </dd>
          </div>
          {promoDiscount > 0 && (
            <div className="flex justify-between text-text-secondary">
              <dt className="flex items-center gap-1.5">
                <BadgePercent aria-hidden className="size-3.5 text-ok" /> Promo ({appliedPromo?.code})
              </dt>
              <dd className="font-medium tabular-nums text-ok">-{formatCurrency(promoDiscount)}</dd>
            </div>
          )}
          <div className="flex items-baseline justify-between border-t border-border pt-2.5">
            <dt className="text-base font-semibold text-text-primary">Total</dt>
            <dd className="font-display text-2xl font-bold tracking-wide tabular-nums text-ink">
              {formatCurrency(grandTotal)}
            </dd>
          </div>
        </dl>

        <Button onClick={openPayment} disabled={cart.length === 0} size="xl" className="w-full">
          <CheckCircle aria-hidden className="size-5 text-chrome-300" />
          Checkout
        </Button>
      </div>
    </>
  );

  return (
    <div className="flex h-full min-h-0 select-none flex-col lg:flex-row lg:gap-4 lg:p-4">
      {/* Catalog */}
      <section
        aria-label="Products"
        className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-surface lg:rounded-lg lg:border lg:border-border"
      >
        <div className="shrink-0 space-y-2.5 border-b border-border p-3 sm:p-4">
          <PosSearchField
            ref={searchRef}
            value={searchQuery}
            onChange={setSearchQuery}
            onSubmit={handleBarcodeSubmit}
            placeholder="Scan barcode or search product / SKU (Press Enter to add)..."
            showF1Hint
          />
          <PosFlash message={scanMessage} />
          <CategoryChips chips={categoryChips} selected={selectedCategory} onSelect={setSelectedCategory} />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-canvas p-3 sm:p-4">
          <ProductGrid empty={filteredProducts.length === 0}>
            {filteredProducts.map((product) => {
              const totalStock = product.variants.reduce((acc, v) => acc + v.stockQuantity, 0);
              const isLowStock = totalStock > 0 && totalStock <= 5;
              const minPrice = Math.min(...product.variants.map((v) => v.retailPrice));
              return (
                <ProductTile
                  key={product.id}
                  name={product.name}
                  meta={`${product.brand.name} • ${product.category.name}`}
                  categoryName={product.category.name}
                  imageUrl={productCatalogImageUrl(product)}
                  priceLabel={formatCurrency(minPrice)}
                  stockLabel={totalStock === 0 ? 'Out' : `${totalStock} left`}
                  stockTone={totalStock === 0 ? 'out' : isLowStock ? 'low' : 'ok'}
                  actionLabel="Add"
                  onClick={() => setActiveModalProduct(product)}
                />
              );
            })}
          </ProductGrid>
        </div>
      </section>

      <CartSurface
        isWide={isWide}
        open={cartOpen}
        onOpenChange={setCartOpen}
        title="Cart"
        widthClass="w-[22rem] xl:w-[24rem]"
        bar={
          <CartBar
            count={itemCount}
            countLabel={itemCount === 1 ? 'item' : 'items'}
            total={grandTotal}
            onOpen={() => setCartOpen(true)}
            onCheckout={openPayment}
            checkoutLabel="Checkout"
          />
        }
      >
        {cartPanel}
      </CartSurface>

      {/* Variant Selector Modal */}
      {activeModalProduct && (
        <VariantSelectorModal
          product={activeModalProduct}
          mode="RETAIL"
          onClose={() => setActiveModalProduct(null)}
          onAddToCart={handleAddToCart}
        />
      )}

      {/* Payment Modal */}
      {showPaymentModal && (
        <PaymentModal
          mode="RETAIL"
          grandTotal={grandTotal}
          onClose={() => setShowPaymentModal(false)}
          onCompleteSale={handleCompleteSale}
        />
      )}

      {retailCashShortfall != null && (
        <CashDrawerModal
          tray="RETAIL"
          initialTab="ADD"
          initialAddAmount={retailCashShortfall}
          initialAddReason="Float for customer change"
          onClose={() => setRetailCashShortfall(null)}
        />
      )}

      {/* Hidden Thermal Receipt Printable Layout */}
      {completedSalePreview && (
        <SaleCompleteConfirmationModal
          mode="RETAIL"
          sale={completedSalePreview}
          onClose={() => {
            setCompletedSalePreview(null);
            setLastCompletedSale(null);
          }}
        />
      )}

      {lastCompletedSale && !completedSalePreview && (
        <ThermalReceipt sale={lastCompletedSale} />
      )}
    </div>
  );
}
