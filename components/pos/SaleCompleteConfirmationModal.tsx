'use client';

import React, { useMemo } from 'react';
import { CheckCircle, Printer, X } from 'lucide-react';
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
    <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4 print:p-0">
      <div
        className={cn(
          'bg-surface border border-border rounded-lg w-full overflow-hidden shadow-float flex flex-col max-h-[90vh] print:max-h-none print:border-0 print:shadow-none print:bg-transparent',
          mode === 'WHOLESALE' ? 'max-w-4xl' : 'max-w-md'
        )}
      >
        <div className="p-4 border-b border-border flex items-start justify-between gap-3 shrink-0 print:hidden">
          <div className="flex items-start gap-3 min-w-0">
            <div className="p-2 rounded-full bg-success-soft text-success shrink-0">
              <CheckCircle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-text-primary">
                {mode === 'WHOLESALE' ? 'Wholesale invoice generated' : 'Sale completed'}
              </h2>
              <p className="text-xs text-text-secondary mt-0.5">
                {sale.invoiceNumber} · {formatCurrency(sale.grandTotal)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-sm hover:bg-surface-hover text-text-tertiary hover:text-text-primary flex items-center justify-center shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto flex-1 min-h-0 print:p-0 print:overflow-visible">
          <p className="text-xs text-text-secondary leading-relaxed print:hidden">
            {mode === 'WHOLESALE'
              ? 'Wholesale sales invoice preview below. Click "Print invoice" to generate physical printout or save as PDF.'
              : 'Receipt preview below. Click "Print receipt" to produce the physical receipt.'}
          </p>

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

        <div className="p-4 border-t border-border flex flex-col sm:flex-row gap-2 sm:justify-end shrink-0 print:hidden">
          <Button type="button" variant="secondary" onClick={handlePrint} className="sm:order-1">
            <Printer className="w-4 h-4" />{' '}
            {mode === 'WHOLESALE' ? 'Print invoice' : 'Print receipt'}
          </Button>
          <Button type="button" onClick={onClose} className="sm:order-2">
            Done — new sale
          </Button>
        </div>
      </div>
    </div>
  );
}
