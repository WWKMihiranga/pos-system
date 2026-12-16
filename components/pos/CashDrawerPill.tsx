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
        disabled={!isLoaded}
        className="flex items-center gap-1.5 bg-canvas border border-border px-2.5 py-1.5 rounded-sm hover:border-accent hover:bg-surface-hover transition-colors text-xs font-medium shrink-0 select-none max-w-[min(100%,14rem)] disabled:hover:border-border disabled:hover:bg-canvas disabled:cursor-wait"
      >
        <Wallet className="w-3.5 h-3.5 text-accent shrink-0" />
        <span className="text-text-tertiary text-2xs hidden sm:inline">{getTrayShortLabel(tray)}:</span>
        {!isLoaded ? (
          <span className="inline-block h-3.5 w-18 rounded-sm animate-shimmer shrink-0 my-0.5" />
        ) : (
          <span className="font-semibold text-text-primary tabular-nums truncate">
            {formatCurrency(cashInTray)}
          </span>
        )}
      </button>

      {showModal && <CashDrawerModal tray={tray} onClose={() => setShowModal(false)} />}
    </>
  );
}
