'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  ShoppingCart,
  Trash2,
  Tag,
  Plus,
  Minus,
  CheckCircle,
  LayoutGrid,
  Search,
  BadgePercent,
  X,
} from 'lucide-react';
import { CartItem, PaymentMethod } from '@/types';
import { productCatalogImageUrl } from '@/lib/product-catalog-image';
import { formatCurrency } from '@/lib/pricing-engine';
import { VariantSelectorModal } from '@/components/pos/VariantSelectorModal';
import { PaymentModal } from '@/components/pos/PaymentModal';
import { SaleCompleteConfirmationModal } from '@/components/pos/SaleCompleteConfirmationModal';
import type { ReceiptPreviewSale } from '@/components/pos/ReceiptPreview';
import { ThermalReceipt } from '@/components/print/ThermalReceipt';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ProductThumb } from '@/components/ui/ProductThumb';
import { CashDrawerModal } from '@/components/pos/CashDrawerModal';
import {
  getCashDrawerData,
  getDrawerTotal,
  recordCashSale,
  refreshCashDrawerCache,
} from '@/lib/cash-drawer';
import { cn } from '@/lib/utils';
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
    const invoiceNumber = `INV-RET-${Date.now().toString().slice(-6)}`;
    const discountAmount = itemsDiscount + cartDiscount + promoDiscount;
    let savedCreatedAt = new Date();

    if (paymentData.paymentMethod === 'CASH') {
      const changeDue = Math.max(0, paymentData.paidAmount - grandTotal);
      if (changeDue > 0) {
        // Change must come from cash already in the retail tray; never top it up silently.
        try {
          await refreshCashDrawerCache();
        } catch (err) {
          alert(err instanceof Error ? err.message : 'Could not check the retail cash tray.');
          return;
        }
        const trayTotal = getDrawerTotal(getCashDrawerData('RETAIL'));
        if (changeDue > trayTotal + 0.001) {
          const shortfall = changeDue - trayTotal;
          alert(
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
          invoiceNumber,
          saleType: 'RETAIL',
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
    } catch (err: any) {
      alert(err.message || 'Could not save sale to the ledger. Please try again.');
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
      cashierName: 'Terminal Cashier',
    };

    if (paymentData.paymentMethod === 'CASH') {
      const netCashCollected = Math.min(grandTotal, paymentData.paidAmount);
      try {
        await recordCashSale(
          netCashCollected,
          'RETAIL',
          `Retail Invoice #${saleRecord.invoiceNumber}`
        );
      } catch (err) {
        console.error('Failed to record cash sale in drawer', err);
        alert(
          err instanceof Error
            ? err.message
            : 'Sale saved but cash drawer was not updated. Check Main Cash / retail tray.'
        );
      }
    }

    if (redeemedPromo) {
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

  return (
    <div className="h-full p-4 flex flex-col lg:flex-row gap-4 select-none">
      {/* LEFT COLUMN: Catalog & Search */}
      <div className="flex-1 flex flex-col min-w-0 bg-surface border border-border rounded-md overflow-hidden">
        {/* Search & Category Filter Header */}
        <div className="p-3 border-b border-border space-y-3 shrink-0">
          <form onSubmit={handleBarcodeSubmit} className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-tertiary pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Scan barcode or search product / SKU (Press Enter to add)..."
              className="w-full bg-surface border border-border pl-9 pr-3 py-2.5 rounded-sm text-sm text-text-primary placeholder:text-text-tertiary outline-none transition-colors focus:border-accent focus:ring-1 focus:ring-accent"
            />
          </form>

          {scanMessage && (
            <div className="bg-success-soft border border-success-soft-border text-success text-xs font-semibold px-3 py-2 rounded-sm flex items-center gap-2 animate-fadeIn">
              <CheckCircle className="w-4 h-4 shrink-0" />
              <span>{scanMessage}</span>
            </div>
          )}

          {/* Category Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {categoryChips.map((cat) => {
              const isSelected = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={cn(
                    'px-3 py-1.5 rounded-sm text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors border',
                    isSelected
                      ? 'bg-accent text-white border-accent'
                      : 'bg-surface text-text-secondary border-border hover:border-text-tertiary hover:text-text-primary'
                  )}
                >
                  {cat.id === 'ALL' ? (
                    <LayoutGrid className="w-3.5 h-3.5" />
                  ) : (
                    <Tag className="w-3.5 h-3.5" />
                  )}
                  {cat.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Product Cards Grid */}
        <div className="flex-1 overflow-y-auto p-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 content-start">
          {filteredProducts.map((product) => {
            const totalStock = product.variants.reduce((acc, v) => acc + v.stockQuantity, 0);
            const isLowStock = totalStock > 0 && totalStock <= 5;
            const minPrice = Math.min(...product.variants.map((v) => v.retailPrice));

            return (
              <button
                key={product.id}
                onClick={() => setActiveModalProduct(product)}
                className="text-left border border-border rounded-md p-2.5 flex flex-col justify-between hover:border-accent transition-colors bg-surface h-fit"
              >
                <div>
                  {/* Top Badges */}
                  <div className="flex items-center justify-between mb-2 gap-1">
                    <Badge variant="neutral" className="truncate">
                      {product.brand.name} • {product.category.name}
                    </Badge>
                    <Badge variant={totalStock === 0 ? 'danger' : isLowStock ? 'warning' : 'success'}>
                      {totalStock === 0 ? 'Out' : `${totalStock} left`}
                    </Badge>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <ProductThumb
                      categoryName={product.category.name}
                      imageUrl={productCatalogImageUrl(product)}
                      alt={product.name}
                      className="w-10 h-10 rounded-sm shrink-0"
                      iconClassName="w-5 h-5"
                    />
                    <div className="min-w-0 flex-1">
                      <h3 className="font-medium text-xs text-text-primary line-clamp-1 leading-snug">
                        {product.name}
                      </h3>
                      <p className="text-2xs text-text-secondary mt-0.5">
                        {product.variants.length} variant{product.variants.length > 1 ? 's' : ''}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-2.5 pt-2 border-t border-border flex items-center justify-between text-xs">
                  <span className="text-xs font-semibold text-text-primary tabular-nums">
                    {formatCurrency(minPrice)}
                  </span>
                  <span className="flex items-center gap-1 text-accent font-medium text-2xs">
                    <Plus className="w-3.5 h-3.5" /> Add
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* RIGHT COLUMN: POS Cart & Checkout */}
      <div className="w-full lg:w-80 bg-surface border border-border rounded-md flex flex-col select-none shrink-0 overflow-hidden">
        {/* Cart Header */}
        <div className="p-3 border-b border-border flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-text-secondary" />
            <h2 className="font-semibold text-sm text-text-primary">Cart</h2>
            <Badge variant="neutral">{cart.reduce((a, b) => a + b.quantity, 0)} items</Badge>
          </div>
          {cart.length > 0 && (
            <button
              onClick={() => setCart([])}
              className="text-xs text-danger hover:underline flex items-center gap-1 font-medium"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
          )}
        </div>

        {/* Cart Items List */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
          {cart.length === 0 ? (
            <EmptyState
              icon={ShoppingCart}
              title="Cart is empty"
              description="Search or select a product to begin a sale."
            />
          ) : (
            cart.map((item) => (
              <div
                key={item.variantId}
                className="border border-border rounded-sm p-2.5 flex items-center justify-between gap-2"
              >
                <div className="flex-1 min-w-0">
                  <h4 className="font-medium text-xs text-text-primary truncate">
                    {item.productName}
                  </h4>
                  <div className="flex items-center gap-1.5 text-2xs text-text-secondary mt-0.5">
                    <span>{item.color} / {item.size}</span>
                    <span className="text-text-tertiary">•</span>
                    <span className="font-mono text-text-tertiary">{item.sku}</span>
                  </div>
                  <div className="text-xs font-semibold text-text-primary mt-1 tabular-nums">
                    {formatCurrency(item.effectiveUnitPrice)}
                  </div>
                </div>

                {/* Quantity Controls */}
                <div className="flex items-center gap-1 bg-surface-hover p-0.5 rounded-sm border border-border shrink-0">
                  <button
                    onClick={() => updateQuantity(item.variantId, -1)}
                    className="w-6 h-6 rounded-sm hover:bg-surface flex items-center justify-center text-text-secondary"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-6 text-center text-xs font-medium text-text-primary tabular-nums">
                    {item.quantity}
                  </span>
                  <button
                    onClick={() => updateQuantity(item.variantId, 1)}
                    className="w-6 h-6 rounded-sm hover:bg-surface flex items-center justify-center text-text-secondary"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>

                <button
                  onClick={() => removeItem(item.variantId)}
                  className="text-text-tertiary hover:text-danger p-1 transition-colors shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        {/* Cart Totals & Checkout Button */}
        <div className="p-3 border-t border-border space-y-2.5 shrink-0">
          {/* Promo Code */}
          <div className="space-y-1.5">
            {appliedPromo ? (
              <div className="flex items-center justify-between gap-2 bg-success-soft border border-success-soft-border rounded-sm px-2.5 py-1.5">
                <span className="flex items-center gap-1.5 text-xs font-medium text-success">
                  <BadgePercent className="w-3.5 h-3.5" />
                  {appliedPromo.code} · {appliedPromo.label}
                </span>
                <button
                  onClick={removePromo}
                  className="text-success hover:opacity-70 transition-opacity"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={promoCodeInput}
                  onChange={(e) => {
                    setPromoCodeInput(e.target.value);
                    if (promoError) setPromoError(null);
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && handleApplyPromo()}
                  placeholder="Promo code"
                  className="flex-1 min-w-0 bg-surface border border-border text-xs text-text-primary rounded-sm px-2.5 py-1.5 outline-none focus:border-accent placeholder:text-text-tertiary"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleApplyPromo}
                  disabled={!promoCodeInput.trim() || isApplyingPromo}
                >
                  {isApplyingPromo ? 'Checking…' : 'Apply'}
                </Button>
              </div>
            )}
            {promoError && <p className="text-2xs text-danger">{promoError}</p>}
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-text-secondary">
              <span>Subtotal</span>
              <span className="text-text-primary tabular-nums">{formatCurrency(subtotal)}</span>
            </div>

            {/* Discount Row */}
            <div className="flex justify-between items-center text-text-secondary">
              <span className="flex items-center gap-1">
                <Tag className="w-3 h-3" /> Discount
              </span>
              <input
                type="number"
                value={cartDiscount}
                onChange={(e) => setCartDiscount(parseFloat(e.target.value) || 0)}
                placeholder="Rs. 0"
                className="w-24 text-right bg-surface border border-border text-xs text-text-primary rounded-sm px-2 py-1 outline-none focus:border-accent tabular-nums"
              />
            </div>

            {promoDiscount > 0 && (
              <div className="flex justify-between text-success">
                <span className="flex items-center gap-1">
                  <BadgePercent className="w-3 h-3" /> Promo ({appliedPromo?.code})
                </span>
                <span className="tabular-nums">-{formatCurrency(promoDiscount)}</span>
              </div>
            )}

            <div className="flex justify-between items-baseline text-sm font-semibold text-text-primary pt-2 border-t border-border">
              <span>Total</span>
              <span className="text-accent text-lg tabular-nums">
                {formatCurrency(grandTotal)}
              </span>
            </div>
          </div>

          <Button
            onClick={() => setShowPaymentModal(true)}
            disabled={cart.length === 0}
            size="lg"
            className="w-full"
          >
            <CheckCircle className="w-4 h-4" />
            Checkout
          </Button>
        </div>
      </div>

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
