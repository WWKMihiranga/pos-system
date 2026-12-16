'use client';

import React, { useMemo } from 'react';
import { Eye, Printer, X } from 'lucide-react';
import { formatCurrency } from '@/lib/pricing-engine';
import { Button } from '@/components/ui/Button';
import { ReceiptPreview, type ReceiptPreviewSale } from '@/components/pos/ReceiptPreview';
import { A4Invoice, A4InvoicePreview } from '@/components/print/A4Invoice';
import { ThermalReceipt } from '@/components/print/ThermalReceipt';
import { receiptPreviewToA4Invoice, receiptPreviewToThermalReceipt } from '@/lib/map-sale-for-print';
import { cn } from '@/lib/utils';

interface SaleInvoiceViewModalProps {
  mode: 'RETAIL' | 'WHOLESALE';
  sale: ReceiptPreviewSale;
  onClose: () => void;
}

export function SaleInvoiceViewModal({ mode, sale, onClose }: SaleInvoiceViewModalProps) {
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
      aria-label={mode === 'WHOLESALE' ? 'Wholesale tax invoice' : 'Retail receipt'}
      className="fixed inset-0 z-[60] flex items-stretch justify-center bg-ink/55 sm:items-center sm:p-4 print:p-0"
    >
      <div
        className={cn(
          'flex w-full flex-col overflow-hidden bg-surface shadow-float sm:max-h-[90vh] sm:rounded-lg sm:border sm:border-border print:max-h-none print:border-0 print:shadow-none print:bg-transparent',
          mode === 'WHOLESALE' ? 'sm:max-w-4xl' : 'sm:max-w-md'
        )}
      >
        <div className="p-4 border-b border-border flex items-start justify-between gap-3 shrink-0 print:hidden">
          <div className="flex items-start gap-3 min-w-0">
            <div className="p-2 rounded-full bg-canvas text-text-secondary shrink-0">
              <Eye className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-text-primary">
                {mode === 'WHOLESALE' ? 'Wholesale tax invoice' : 'Retail receipt'}
              </h2>
              <p className="text-xs text-text-secondary mt-0.5">
                {sale.invoiceNumber} · {formatCurrency(sale.grandTotal)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex size-10 shrink-0 items-center justify-center rounded-md text-text-secondary hover:bg-chrome-100 hover:text-text-primary"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex-1 min-h-0 print:overflow-visible print:p-0">
          {mode === 'WHOLESALE' && wholesaleInvoice ? (
            <A4InvoicePreview sale={wholesaleInvoice} />
          ) : (
            <div className="mx-auto w-full max-w-[280px]">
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

        <div className="p-4 border-t border-border flex justify-end gap-2 shrink-0 print:hidden">
          <Button type="button" variant="secondary" onClick={handlePrint}>
            <Printer className="w-4 h-4" />
            {mode === 'WHOLESALE' ? 'Print invoice' : 'Print receipt'}
          </Button>
          <Button type="button" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
