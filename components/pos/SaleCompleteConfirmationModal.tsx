'use client';

import React, { useMemo } from 'react';
import { Printer, X } from 'lucide-react';
import { formatCurrency } from '@/lib/pricing-engine';
import { Button } from '@/components/ui/Button';
import { ReceiptPreview, ReceiptPreviewSale } from '@/components/pos/ReceiptPreview';
import { A4Invoice, A4InvoicePreview } from '@/components/print/A4Invoice';
import { ThermalReceipt } from '@/components/print/ThermalReceipt';
import { receiptPreviewToA4Invoice, receiptPreviewToThermalReceipt } from '@/lib/map-sale-for-print';
import { cn } from '@/lib/utils';

interface SaleCompleteConfirmationModalProps {
  mode: 'RETAIL' | 'WHOLESALE';
  sale: ReceiptPreviewSale;
  onClose: () => void;
}

export function SaleCompleteConfirmationModal({
  mode,
  sale,
  onClose,
}: SaleCompleteConfirmationModalProps) {
  const wholesaleInvoice = useMemo(
    () => (mode === 'WHOLESALE' ? receiptPreviewToA4Invoice(sale) : null),
    [mode, sale]
  );
  const retailReceipt = useMemo(
    () => (mode === 'RETAIL' ? receiptPreviewToThermalReceipt(sale) : null),
    [mode, sale]
  );

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sale-complete-title"
      className="fixed inset-0 z-[60] flex items-stretch justify-center bg-ink/55 sm:items-center sm:p-4 print:p-0"
    >
      <div
        className={cn(
          'flex w-full flex-col overflow-hidden bg-surface shadow-float sm:max-h-[90vh] sm:rounded-lg sm:border sm:border-border print:max-h-none print:border-0 print:shadow-none print:bg-transparent',
          mode === 'WHOLESALE' ? 'sm:max-w-4xl' : 'sm:max-w-md'
        )}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-4 sm:px-5 print:hidden">
          <div className="flex min-w-0 items-center gap-3.5">
            <svg
              aria-hidden
              viewBox="0 0 52 52"
              className="success-tick size-12 shrink-0"
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="26" cy="26" r="24" stroke="var(--color-ok)" strokeWidth="2.5" />
              <path d="M15 27 l7.5 7.5 L37 19" stroke="var(--color-ok)" strokeWidth="4" />
            </svg>
            <div className="min-w-0">
              <h2 id="sale-complete-title" className="font-display text-xl font-semibold tracking-wide text-ink">
                {mode === 'WHOLESALE' ? 'Wholesale invoice generated' : 'Sale completed'}
              </h2>
              <p className="mt-0.5 truncate text-sm text-text-secondary">
                <span className="font-mono">{sale.invoiceNumber}</span> ·{' '}
                <span className="font-semibold tabular-nums text-text-primary">{formatCurrency(sale.grandTotal)}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex size-10 shrink-0 items-center justify-center rounded-md text-text-secondary hover:bg-chrome-100 hover:text-text-primary"
            aria-label="Close"
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-canvas p-4 sm:p-5 print:overflow-visible print:bg-transparent print:p-0">
          <p className="text-sm leading-relaxed text-text-secondary print:hidden">
            {mode === 'WHOLESALE'
              ? 'Wholesale sales invoice preview below. Click "Print invoice" to generate physical printout or save as PDF.'
              : 'Receipt preview below. Click "Print receipt" to produce the physical receipt.'}
          </p>

          {mode === 'WHOLESALE' && wholesaleInvoice ? (
            <A4InvoicePreview sale={wholesaleInvoice} />
          ) : (
            <div className="mx-auto w-full max-w-[280px] shadow-raise">
              <ReceiptPreview sale={sale} mode={mode} />
            </div>
          )}
        </div>

        {mode === 'WHOLESALE' && wholesaleInvoice && (
          <A4Invoice sale={wholesaleInvoice} />
        )}
        {mode === 'RETAIL' && retailReceipt && (
          <ThermalReceipt sale={retailReceipt} />
        )}

        <div className="grid shrink-0 grid-cols-2 gap-2 border-t border-border px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex sm:justify-end sm:px-5 print:hidden">
          <Button type="button" variant="secondary" size="lg" onClick={handlePrint} className="sm:order-1">
            <Printer aria-hidden className="size-5 text-chrome-500" />{' '}
            {mode === 'WHOLESALE' ? 'Print invoice' : 'Print receipt'}
          </Button>
          <Button type="button" size="lg" onClick={onClose} className="sm:order-2" autoFocus>
            Done — new sale
          </Button>
        </div>
      </div>
    </div>
  );
}
