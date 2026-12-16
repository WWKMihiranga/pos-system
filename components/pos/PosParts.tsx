'use client';

/**
 * Shared, presentation-only building blocks for the Retail and Wholesale tills.
 * No state about the sale lives here: every value and handler comes from the till.
 */

import React from 'react';
import { CheckCircle2, LayoutGrid, Minus, Plus, Search, ShoppingBag, Tag, X } from 'lucide-react';
import { formatCurrency } from '@/lib/pricing-engine';
import { ProductThumb } from '@/components/ui/ProductThumb';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/shadcn/drawer';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/shadcn/sheet';
import { useIsDesktopDialog, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utils';

/** Cart column beside the products from 1024 px; a sheet below that. */
export function useWideTill() {
  return useMediaQuery('(min-width: 1024px)', true);
}

/* ------------------------------------------------------------------ search */

export const PosSearchField = React.forwardRef<
  HTMLInputElement,
  {
    value: string;
    onChange: (value: string) => void;
    onSubmit: (e: React.FormEvent) => void;
    placeholder: string;
    showF1Hint?: boolean;
  }
>(function PosSearchField({ value, onChange, onSubmit, placeholder, showF1Hint }, ref) {
  return (
    <form onSubmit={onSubmit} className="relative" role="search">
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-chrome-500"
      />
      <input
        ref={ref}
        type="text"
        inputMode="search"
        enterKeyHint="enter"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className={cn(
          'h-12 w-full rounded-md border border-border-strong bg-surface pr-3 pl-11 text-[0.9375rem] text-text-primary',
          'placeholder:text-text-tertiary outline-none transition-[border-color,box-shadow] duration-150',
          'hover:border-chrome-400 focus:border-ink focus:ring-3 focus:ring-ink/10',
          showF1Hint && 'lg:pr-14'
        )}
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute top-1/2 right-1.5 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-chrome-500 hover:bg-chrome-100 hover:text-ink"
        >
          <X aria-hidden className="size-4" />
        </button>
      ) : (
        showF1Hint && (
          <kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded-sm border border-border bg-chrome-50 px-1.5 py-0.5 font-mono text-3xs text-text-secondary lg:block">
            F1
          </kbd>
        )
      )}
    </form>
  );
});

/** Scan / dealer messages. Same text as before; now with a clear tone. */
export function PosFlash({ message }: { message: string | null }) {
  if (!message) return null;
  const isProblem = /^out of stock/i.test(message);
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex animate-fadeIn items-center gap-2.5 rounded-md border px-3 py-2.5 text-sm font-medium',
        isProblem
          ? 'border-danger-soft-border bg-danger-soft text-danger'
          : 'border-ok-border bg-surface text-text-primary'
      )}
    >
      <CheckCircle2 aria-hidden className={cn('size-4.5 shrink-0', isProblem ? 'text-danger' : 'text-ok')} />
      <span className="min-w-0">{message}</span>
    </div>
  );
}

/* ---------------------------------------------------------- category chips */

export function CategoryChips({
  chips,
  selected,
  onSelect,
}: {
  chips: Array<{ id: string; name: string }>;
  selected: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Categories"
      className="scrollbar-none -mx-3 flex items-center gap-2 overflow-x-auto px-3 pb-0.5 sm:mx-0 sm:px-0"
    >
      {chips.map((cat) => {
        const isSelected = selected === cat.id;
        const Icon = cat.id === 'ALL' ? LayoutGrid : Tag;
        return (
          <button
            key={cat.id}
            type="button"
            role="tab"
            aria-selected={isSelected}
            onClick={() => onSelect(cat.id)}
            className={cn(
              'flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors pointer-coarse:h-11',
              isSelected
                ? 'border-ink bg-ink text-white'
                : 'border-border bg-surface text-text-secondary hover:border-chrome-400 hover:text-text-primary active:bg-chrome-100'
            )}
          >
            <Icon aria-hidden className={cn('size-4', isSelected ? 'text-chrome-300' : 'text-chrome-500')} />
            {cat.name}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------ product tile */

export type StockTone = 'ok' | 'low' | 'out';

/** Stock chip over the photo: plain when fine; solid amber or red, white text, when it matters. */
const STOCK_CHIP: Record<StockTone, string> = {
  ok: 'bg-surface/95 text-text-primary',
  low: 'bg-warn text-white',
  out: 'bg-danger text-white',
};

export function ProductTile({
  name,
  meta,
  categoryName,
  imageUrl,
  priceLabel,
  stockLabel,
  stockTone,
  flag,
  actionLabel,
  onClick,
}: {
  name: string;
  meta: string;
  categoryName: string;
  imageUrl?: string | null;
  priceLabel: string;
  stockLabel: string;
  stockTone: StockTone;
  /** Small extra marker, e.g. "Tiers" on wholesale. */
  flag?: React.ReactNode;
  actionLabel: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${actionLabel} ${name}, ${priceLabel}, ${stockLabel}`}
      className={cn(
        'group/tile relative flex h-full flex-col overflow-hidden rounded-lg border border-border bg-surface text-left',
        'transition-[border-color,box-shadow,transform] duration-150 hover:border-chrome-400 hover:shadow-raise',
        'active:scale-[0.98] motion-reduce:active:scale-100',
        stockTone === 'out' && 'opacity-70'
      )}
    >
      <div className="relative">
        <ProductThumb
          categoryName={categoryName}
          imageUrl={imageUrl}
          alt=""
          className="aspect-[4/3] w-full"
          iconClassName="size-9 sm:size-10"
        />
        {flag && <span className="absolute top-2 left-2">{flag}</span>}
        <span className={cn('absolute right-2 bottom-2 rounded-full px-2 py-0.5 text-2xs font-semibold shadow-xs', STOCK_CHIP[stockTone])}>
          {stockLabel}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <span className="truncate text-2xs font-medium text-text-tertiary">{meta}</span>
        <span className="line-clamp-2 text-sm leading-snug font-semibold text-text-primary">{name}</span>
        <span className="mt-auto flex items-end justify-between gap-2 pt-1.5">
          <span className="min-w-0 text-sm leading-tight font-bold tabular-nums text-ink">{priceLabel}</span>
          <span
            aria-hidden
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-white transition-colors group-hover/tile:bg-chrome-800"
          >
            <Plus className="size-4.5" strokeWidth={2.5} />
          </span>
        </span>
      </div>
    </button>
  );
}

export function ProductGrid({ children, empty }: { children: React.ReactNode; empty?: boolean }) {
  if (empty) {
    return (
      <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
        <Search aria-hidden className="mb-3 size-9 text-chrome-400" strokeWidth={1.5} />
        <p className="text-sm font-medium text-text-primary">No products match</p>
        <p className="mt-1 text-xs text-text-secondary">Try another name, SKU or category.</p>
      </div>
    );
  }
  return (
    // Columns follow the space the grid actually has (container query), not the window:
    // the sidebar or rail takes a different share at each size. Tiles stay at least ~180 px.
    <div className="@container">
      <div className="grid grid-cols-2 content-start gap-2.5 sm:gap-3 @xl:grid-cols-3 @4xl:grid-cols-4">
        {children}
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- steppers */

export function QtyStepper({
  value,
  onDecrement,
  onIncrement,
  label,
  canIncrement = true,
}: {
  value: number;
  onDecrement: () => void;
  onIncrement: () => void;
  label: string;
  canIncrement?: boolean;
}) {
  const btn =
    'flex size-10 items-center justify-center rounded-md text-text-primary transition-colors hover:bg-surface active:bg-chrome-200 disabled:opacity-35 pointer-coarse:size-11';
  return (
    <div className="flex shrink-0 items-center rounded-lg border border-border bg-chrome-50 p-0.5">
      <button type="button" onClick={onDecrement} aria-label={`One less ${label}`} className={btn}>
        <Minus aria-hidden className="size-4" />
      </button>
      <span className="w-8 text-center text-sm font-semibold tabular-nums text-text-primary" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        onClick={onIncrement}
        disabled={!canIncrement}
        aria-label={`One more ${label}`}
        className={btn}
      >
        <Plus aria-hidden className="size-4" />
      </button>
    </div>
  );
}

/* ------------------------------------------------------------ cart surface */

/**
 * Wide screens: the cart is a column beside the products.
 * Smaller screens: a sticky summary bar; the full cart opens as a bottom sheet
 * (phones) or a right slide-over (tablets). The cart content is mounted once.
 */
export function CartSurface({
  isWide,
  open,
  onOpenChange,
  title,
  widthClass,
  bar,
  children,
}: {
  isWide: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  widthClass: string;
  bar: React.ReactNode;
  children: React.ReactNode;
}) {
  const isTabletUp = useIsDesktopDialog();

  if (isWide) {
    return (
      <aside
        aria-label={title}
        className={cn('flex shrink-0 flex-col overflow-hidden rounded-lg border border-border bg-surface', widthClass)}
      >
        {children}
      </aside>
    );
  }

  return (
    <>
      {bar}
      {isTabletUp ? (
        <Sheet open={open} onOpenChange={onOpenChange}>
          <SheetContent side="right" className="w-[min(26rem,92vw)] gap-0 p-0 sm:max-w-md" showCloseButton={false}>
            <SheetTitle className="sr-only">{title}</SheetTitle>
            <SheetDescription className="sr-only">Items, totals and checkout</SheetDescription>
            <div className="flex h-full min-h-0 flex-col">{children}</div>
          </SheetContent>
        </Sheet>
      ) : (
        <Drawer open={open} onOpenChange={onOpenChange} repositionInputs={false}>
          <DrawerContent className="flex h-[88dvh] max-h-[88dvh] flex-col rounded-t-xl">
            <DrawerTitle className="sr-only">{title}</DrawerTitle>
            <DrawerDescription className="sr-only">Items, totals and checkout</DrawerDescription>
            <div className="flex min-h-0 flex-1 flex-col">{children}</div>
          </DrawerContent>
        </Drawer>
      )}
    </>
  );
}

/** Sticky bottom bar (below 1024 px): what's in the cart + the next step. */
export function CartBar({
  count,
  countLabel,
  total,
  onOpen,
  onCheckout,
  checkoutLabel,
}: {
  count: number;
  countLabel: string;
  total: number;
  onOpen: () => void;
  onCheckout: () => void;
  checkoutLabel: string;
}) {
  const empty = count === 0;
  return (
    <div className="shrink-0 border-t border-border bg-surface/95 px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-[0_-6px_18px_-12px_rgb(22_23_26/0.35)] backdrop-blur-md">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpen}
          className="flex h-13 min-w-0 flex-1 items-center gap-3 rounded-lg border border-border bg-surface px-3 text-left transition-colors active:bg-chrome-100"
        >
          <span className="relative flex size-9 shrink-0 items-center justify-center rounded-md bg-chrome-100">
            <ShoppingBag aria-hidden className="size-5 text-ink" />
            {!empty && (
              <span className="absolute -top-1.5 -right-1.5 grid min-w-5 place-items-center rounded-full bg-brand px-1 text-[0.6875rem] leading-5 font-bold text-white tabular-nums">
                {count}
              </span>
            )}
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-2xs text-text-secondary">
              {empty ? 'Cart is empty' : `${count} ${countLabel} · View`}
            </span>
            <span className="block truncate text-base font-bold tabular-nums text-ink">{formatCurrency(total)}</span>
          </span>
        </button>
        <button
          type="button"
          onClick={onCheckout}
          disabled={empty}
          className="flex h-13 shrink-0 items-center gap-2 rounded-lg bg-ink px-5 text-base font-semibold text-white transition-colors active:bg-chrome-800 disabled:bg-chrome-300 disabled:text-chrome-600"
        >
          {checkoutLabel}
        </button>
      </div>
    </div>
  );
}
