'use client';

import React, { useState, useEffect } from 'react';
import { Wallet } from 'lucide-react';
import { formatCurrency } from '@/lib/pricing-engine';
import {
  CashDrawerData,
  TrayType,
  getCashDrawerData,
  getDrawerTotal,
  refreshCashDrawerCache,
  subscribeCashDrawer,
  isCashDrawerHydrated,
} from '@/lib/cash-drawer';
import { getTrayShortLabel } from '@/lib/cash-drawer-labels';
import { CashDrawerModal } from '@/components/pos/CashDrawerModal';
import { cn } from '@/lib/utils';

/** Retail = teal, Wholesale = amber, Main cash = indigo (matches ChannelTag). */
const TRAY_TONE: Record<TrayType, { edge: string; glyph: string }> = {
  RETAIL: { edge: 'bg-retail', glyph: 'text-retail' },
  WHOLESALE: { edge: 'bg-wholesale', glyph: 'text-wholesale' },
  MAIN: { edge: 'bg-central', glyph: 'text-central' },
};

interface CashDrawerPillProps {
  tray?: TrayType;
}

export function CashDrawerPill({ tray = 'RETAIL' }: CashDrawerPillProps) {
  const [isLoaded, setIsLoaded] = useState<boolean>(() => isCashDrawerHydrated());
  const [drawerData, setDrawerData] = useState<CashDrawerData>(() => getCashDrawerData(tray));
  const [showModal, setShowModal] = useState<boolean>(false);

  useEffect(() => {
    void refreshCashDrawerCache()
      .then(() => {
        setDrawerData(getCashDrawerData(tray));
        setIsLoaded(true);
      })
      .catch((err) => {
        console.error(err);
        setIsLoaded(true);
      });

    const unsubscribe = subscribeCashDrawer((update) => {
      if (!update.tray || update.tray === tray) {
        setDrawerData(update.data ?? getCashDrawerData(tray));
        setIsLoaded(true);
      }
    });

    return () => unsubscribe();
  }, [tray]);

  const cashInTray = getDrawerTotal(drawerData);
  const pillTitle =
    tray === 'MAIN'
      ? `Main Cash: ${formatCurrency(cashInTray)}`
      : `View & manage ${getTrayShortLabel(tray)} balance`;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (isLoaded) setShowModal(true);
        }}
        title={isLoaded ? pillTitle : `Loading ${getTrayShortLabel(tray)} balance...`}
        aria-label={isLoaded ? pillTitle : `Loading ${getTrayShortLabel(tray)} balance`}
        disabled={!isLoaded}
        className={cn(
          'relative flex h-9 shrink-0 select-none items-center gap-2 overflow-hidden rounded-md border border-border bg-surface pr-3 pl-3.5 text-xs font-medium',
          'max-w-[min(100%,15rem)] transition-[border-color,background-color,box-shadow] duration-150',
          'hover:border-chrome-400 hover:shadow-raise active:bg-chrome-50 pointer-coarse:h-10',
          'disabled:cursor-wait disabled:hover:border-border disabled:hover:shadow-none'
        )}
      >
        {/* Channel edge: which tray this is, at a glance. */}
        <span aria-hidden className={cn('absolute inset-y-0 left-0 w-1', TRAY_TONE[tray].edge)} />
        <Wallet aria-hidden className={cn('size-4 shrink-0', TRAY_TONE[tray].glyph)} />
        <span className="hidden text-2xs text-text-secondary sm:inline">{getTrayShortLabel(tray)}</span>
        {!isLoaded ? (
          <span className="inline-block h-3.5 w-18 shrink-0 rounded-sm animate-shimmer" />
        ) : (
          <span className="truncate font-semibold tabular-nums text-text-primary">
            {formatCurrency(cashInTray)}
          </span>
        )}
      </button>

      {showModal && <CashDrawerModal tray={tray} onClose={() => setShowModal(false)} />}
    </>
  );
}
