'use client';

import React, { useMemo, useState, useRef, useEffect } from 'react';
import { Banknote, Printer, CheckCircle, FileCheck, Loader2, Check } from 'lucide-react';
import { PaymentMethod, SalePaymentLine } from '@/types';
import { formatCurrency } from '@/lib/pricing-engine';
import {
  WHOLESALE_PAYMENT_METHODS,
  type WholesaleCheckoutMethod,
  resolveSalePaymentMethodFromLines,
  sumPaymentLines,
} from '@/lib/sale-payment-lines';
import { Button } from '@/components/ui/Button';
import { ResponsiveDialog } from '@/components/ui/ResponsiveDialog';
import { cn } from '@/lib/utils';
import { ChequeBankNameFields } from '@/components/cheques/ChequeBankNameFields';
import { resolveChequeBankName } from '@/lib/cheque-banks';

function todayDateInputValue(): string {
  return new Date().toISOString().split('T')[0];
}

const WHOLESALE_METHOD_META: Record<
  WholesaleCheckoutMethod,
  { label: string; icon: typeof Banknote }
> = {
  CASH: { label: 'Cash', icon: Banknote },
  CHEQUE: { label: 'Bank cheque', icon: FileCheck },
};

function emptyWholesaleAmounts(): Record<WholesaleCheckoutMethod, number> {
  return Object.fromEntries(WHOLESALE_PAYMENT_METHODS.map((m) => [m, 0])) as Record<
    WholesaleCheckoutMethod,
    number
  >;
}

function emptyEnabledWholesaleMethods(): Record<WholesaleCheckoutMethod, boolean> {
  return Object.fromEntries(WHOLESALE_PAYMENT_METHODS.map((m) => [m, false])) as Record<
    WholesaleCheckoutMethod,
    boolean
  >;
}

interface PaymentModalProps {
  mode: 'RETAIL' | 'WHOLESALE';
  grandTotal: number;
  customerName?: string;
  onClose: () => void;
  onCompleteSale: (paymentData: {
    paymentMethod: PaymentMethod;
    paidAmount: number;
    balanceDue: number;
    dueDate?: string;
    notes?: string;
    paymentLines?: SalePaymentLine[];
    chequeNumber?: string;
    chequeBankAccountId?: string;
    chequeDate?: string;
  }) => void | Promise<void>;
}

export function PaymentModal({
  mode,
  grandTotal,
  customerName,
  onClose,
  onCompleteSale,
}: PaymentModalProps) {
  const [paidAmount, setPaidAmount] = useState<number>(grandTotal);
  const [wholesaleAmounts, setWholesaleAmounts] = useState(emptyWholesaleAmounts);
  const [enabledWholesaleMethods, setEnabledWholesaleMethods] = useState(
    emptyEnabledWholesaleMethods
  );
  const [notes, setNotes] = useState<string>('');
  const [chequeNumber, setChequeNumber] = useState<string>('');
  const [chequeBankSelect, setChequeBankSelect] = useState<string>('');
  const [chequeBankCustom, setChequeBankCustom] = useState<string>('');
  const [chequeBranchName, setChequeBranchName] = useState<string>('');
  const [chequeDate, setChequeDate] = useState<string>(() => todayDateInputValue());
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const isMountedRef = useRef<boolean>(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const resolvedChequeBankName = resolveChequeBankName(chequeBankSelect, chequeBankCustom);

  const wholesaleLines = useMemo((): SalePaymentLine[] => {
    return WHOLESALE_PAYMENT_METHODS.filter((method) => enabledWholesaleMethods[method]).map(
      (method) => {
        const amount = Math.max(0, wholesaleAmounts[method] || 0);
        if (method !== 'CHEQUE' || amount <= 0) {
          return { paymentMethod: method, amount };
        }
        return {
          paymentMethod: method,
          amount,
          chequeNumber: chequeNumber.trim(),
          bankName: resolvedChequeBankName || undefined,
          branchName: chequeBranchName.trim() || undefined,
          chequeDate,
        };
      }
    );
  }, [
    wholesaleAmounts,
    enabledWholesaleMethods,
    chequeNumber,
    resolvedChequeBankName,
    chequeBranchName,
    chequeDate,
  ]);

  const wholesalePaidTotal = sumPaymentLines(wholesaleLines);
  const wholesaleBalanceDue = Math.max(0, grandTotal - wholesalePaidTotal);
  const chequeDetailsRequired =
    mode === 'WHOLESALE' &&
    enabledWholesaleMethods.CHEQUE &&
    (wholesaleAmounts.CHEQUE || 0) > 0;

  const canConfirmRetail = true;

  const canConfirmWholesale =
    (!chequeDetailsRequired ||
      (chequeNumber.trim().length > 0 &&
        resolvedChequeBankName.length > 0 &&
        chequeDate.length > 0)) &&
    wholesalePaidTotal <= grandTotal + 0.001;

  const canConfirm = mode === 'WHOLESALE' ? canConfirmWholesale : canConfirmRetail;

  const changeDue = Math.max(0, paidAmount - grandTotal);
  const balanceDue = Math.max(0, grandTotal - paidAmount);

  const quickCashPresets = [
    grandTotal,
    Math.ceil(grandTotal / 1000) * 1000,
    Math.ceil(grandTotal / 5000) * 5000,
    Math.ceil(grandTotal / 10000) * 10000,
    grandTotal + 5000,
    grandTotal + 10000,
  ];

  const setWholesaleMethodAmount = (method: WholesaleCheckoutMethod, value: number) => {
    setWholesaleAmounts((prev) => ({ ...prev, [method]: Math.max(0, value) }));
  };

  const toggleWholesaleMethod = (method: WholesaleCheckoutMethod, enabled: boolean) => {
    setEnabledWholesaleMethods((prev) => ({ ...prev, [method]: enabled }));
    if (!enabled) {
      setWholesaleMethodAmount(method, 0);
      if (method === 'CHEQUE') {
        setChequeNumber('');
        setChequeBankSelect('');
        setChequeBankCustom('');
        setChequeBranchName('');
        setChequeDate(todayDateInputValue());
      }
    }
  };

  const fillRemainingOnMethod = (method: WholesaleCheckoutMethod) => {
    if (!enabledWholesaleMethods[method]) return;
    const otherTotal = WHOLESALE_PAYMENT_METHODS.filter(
      (m) => m !== method && enabledWholesaleMethods[m]
    ).reduce((sum, m) => sum + Math.max(0, wholesaleAmounts[m] || 0), 0);
    const remaining = Math.max(0, grandTotal - otherTotal);
    setWholesaleMethodAmount(method, remaining);
  };

  const handleConfirm = async () => {
    if (isProcessing) return;
    setIsProcessing(true);
    try {
      if (mode === 'WHOLESALE') {
        const paymentLines = wholesaleLines.filter((line) => line.amount > 0);
        await onCompleteSale({
          paymentMethod: resolveSalePaymentMethodFromLines(paymentLines),
          paidAmount: wholesalePaidTotal,
          balanceDue: wholesaleBalanceDue,
          notes,
          paymentLines,
        });
      } else {
        await onCompleteSale({
          paymentMethod: 'CASH',
          paidAmount,
          balanceDue,
          notes,
        });
      }
    } catch (err) {
      console.error('Failed to complete sale', err);
    } finally {
      if (isMountedRef.current) {
        setIsProcessing(false);
      }
    }
  };

  const amountInput =
    'w-full rounded-md border border-border-strong bg-surface text-text-primary outline-none tabular-nums transition-[border-color,box-shadow] focus:border-ink focus:ring-3 focus:ring-ink/10';
  const textInput =
    'h-11 w-full rounded-md border border-border-strong bg-surface px-3 text-sm text-text-primary outline-none focus:border-ink focus:ring-3 focus:ring-ink/10';

  return (
    <ResponsiveDialog
      open
      onOpenChange={(next) => !next && onClose()}
      dismissible={!isProcessing}
      size="md"
      title={`Complete ${mode === 'RETAIL' ? 'retail sale' : 'wholesale invoice'}`}
      bodyClassName="relative"
      footer={
        <>
          <Button
            type="button"
            variant="ghost"
            disabled={isProcessing}
            onClick={() => window.print()}
            className="md:mr-auto max-md:hidden"
          >
            <Printer aria-hidden className="size-4.5 text-chrome-500" />
            Print
          </Button>
          <Button variant="secondary" onClick={onClose} disabled={isProcessing} className="max-md:hidden">
            Cancel
          </Button>
          <Button size="lg" onClick={handleConfirm} disabled={isProcessing || !canConfirm} className="md:min-w-48">
            {isProcessing ? (
              <>
                <Loader2 aria-hidden className="size-5 shrink-0 animate-spin text-chrome-300" />
                <span>{mode === 'WHOLESALE' ? 'Generating invoice…' : 'Completing sale…'}</span>
              </>
            ) : (
              <>
                <CheckCircle aria-hidden className="size-5 shrink-0 text-chrome-300" />
                <span>Complete sale</span>
              </>
            )}
          </Button>
        </>
      }
    >
      {/* Saving overlay: blocks double-submits while the sale is recorded. */}
      {isProcessing && (
        <div
          role="status"
          aria-live="polite"
          className="absolute inset-0 z-30 flex animate-in flex-col items-center justify-center bg-surface/90 p-6 text-center backdrop-blur-[2px] fade-in duration-200"
        >
          <Loader2 aria-hidden className="mb-3 size-8 animate-spin text-ink" />
          <h3 className="text-base font-semibold text-text-primary">
            {mode === 'WHOLESALE' ? 'Generating wholesale invoice…' : 'Completing retail sale…'}
          </h3>
          <p className="mt-1 max-w-xs text-sm text-text-secondary">
            Recording transaction and preparing invoice preview. Please wait…
          </p>
        </div>
      )}

      <div className="space-y-5">
        {/* Amount to collect */}
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 rounded-lg bg-ink px-4 py-3.5 text-white">
          <div>
            <span className="block text-xs font-medium text-chrome-300">Total payable</span>
            <span className="font-display text-3xl font-bold tracking-wide whitespace-nowrap tabular-nums">
              {formatCurrency(grandTotal)}
            </span>
          </div>
          {mode === 'WHOLESALE' && customerName && (
            <div className="min-w-0 sm:text-right">
              <span className="block text-2xs text-chrome-300">Customer</span>
              <span className="block truncate text-sm font-semibold">{customerName}</span>
            </div>
          )}
        </div>

        {mode === 'RETAIL' ? (
          <>
            <div className="space-y-3">
              <label htmlFor="pay-cash-received" className="block text-sm font-medium text-text-secondary">
                Cash received
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-lg font-semibold text-text-tertiary">
                  Rs.
                </span>
                <input
                  id="pay-cash-received"
                  type="number"
                  inputMode="decimal"
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(parseFloat(e.target.value) || 0)}
                  onFocus={(e) => e.currentTarget.select()}
                  className={cn(amountInput, 'h-16 pr-4 pl-14 text-3xl font-bold')}
                />
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {Array.from(new Set(quickCashPresets)).map((preset, idx) => {
                  const active = paidAmount === preset;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setPaidAmount(preset)}
                      aria-pressed={active}
                      className={cn(
                        'flex h-12 flex-col items-center justify-center rounded-md border px-2 text-sm leading-tight font-semibold tabular-nums transition-colors',
                        active
                          ? 'border-ink bg-chrome-100 text-ink ring-1 ring-ink'
                          : 'border-border bg-surface text-text-primary hover:border-chrome-400 active:bg-chrome-100'
                      )}
                    >
                      {idx === 0 ? <span className="text-3xs font-medium tracking-wide text-text-secondary uppercase">Exact</span> : null}
                      {formatCurrency(preset)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-border bg-surface p-3.5">
                <span className="block text-xs text-text-secondary">Change due</span>
                <span
                  className={cn(
                    'font-display text-2xl font-bold tracking-wide tabular-nums',
                    changeDue > 0 ? 'text-ok' : 'text-text-primary'
                  )}
                >
                  {formatCurrency(changeDue)}
                </span>
              </div>
              <div
                className={cn(
                  'rounded-lg border p-3.5',
                  balanceDue > 0 ? 'border-danger-soft-border bg-danger-soft' : 'border-border bg-surface'
                )}
              >
                <span className="block text-xs text-text-secondary">Balance due</span>
                <span
                  className={cn(
                    'font-display text-2xl font-bold tracking-wide tabular-nums',
                    balanceDue > 0 ? 'text-danger' : 'text-text-primary'
                  )}
                >
                  {formatCurrency(balanceDue)}
                </span>
              </div>
            </div>
          </>
        ) : (
          <>
            <div>
              <span className="mb-1 block text-sm font-medium text-text-secondary">Payment methods</span>
              <p className="mb-3 text-xs leading-relaxed text-text-tertiary">
                Tick each method the customer uses on this invoice. Only selected methods show an amount
                field.
              </p>
              <div className="space-y-2.5">
                {WHOLESALE_PAYMENT_METHODS.map((method) => {
                  const meta = WHOLESALE_METHOD_META[method];
                  const Icon = meta.icon;
                  const enabled = enabledWholesaleMethods[method];
                  const allocatedElsewhere = WHOLESALE_PAYMENT_METHODS.filter(
                    (m) => m !== method && enabledWholesaleMethods[m]
                  ).reduce((sum, m) => sum + Math.max(0, wholesaleAmounts[m] || 0), 0);
                  const remaining = Math.max(0, grandTotal - allocatedElsewhere);
                  return (
                    <div
                      key={method}
                      className={cn(
                        'overflow-hidden rounded-lg border bg-surface transition-colors',
                        enabled ? 'border-ink' : 'border-border'
                      )}
                    >
                      <label className="flex min-h-13 cursor-pointer items-center gap-3 px-3.5 py-2 hover:bg-chrome-50">
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={(e) => toggleWholesaleMethod(method, e.target.checked)}
                          className="peer sr-only"
                        />
                        <span
                          aria-hidden
                          className={cn(
                            'flex size-5.5 shrink-0 items-center justify-center rounded-sm border-2 transition-colors peer-focus-visible:ring-3 peer-focus-visible:ring-ink/20',
                            enabled ? 'border-ink bg-ink' : 'border-chrome-400 bg-surface'
                          )}
                        >
                          {enabled && <Check className="size-3.5 text-white" strokeWidth={3} />}
                        </span>
                        <Icon aria-hidden className="size-5 shrink-0 text-chrome-500" />
                        <span className="text-sm font-semibold text-text-primary">{meta.label}</span>
                      </label>
                      {enabled && (
                        <div className="space-y-3 border-t border-border px-3.5 pt-3 pb-3.5">
                          <div className="flex items-center gap-2">
                            <label htmlFor={`pay-${method}`} className="w-14 shrink-0 text-xs text-text-secondary">
                              Amount
                            </label>
                            <input
                              id={`pay-${method}`}
                              type="number"
                              inputMode="decimal"
                              min={0}
                              step="0.01"
                              value={wholesaleAmounts[method] || ''}
                              onChange={(e) => setWholesaleMethodAmount(method, parseFloat(e.target.value) || 0)}
                              placeholder="0"
                              className={cn(amountInput, 'h-12 min-w-0 flex-1 px-3 text-lg font-bold')}
                            />
                          </div>
                          {remaining > 0 && (
                            <button
                              type="button"
                              onClick={() => fillRemainingOnMethod(method)}
                              className="flex h-10 w-full items-center justify-center rounded-md border border-dashed border-chrome-400 text-sm font-semibold tabular-nums text-ink hover:bg-chrome-50"
                            >
                              +{formatCurrency(remaining)}
                            </button>
                          )}
                          {method === 'CHEQUE' && (
                            <div className="space-y-3 rounded-md border border-border bg-chrome-50 p-3">
                              <p className="text-xs font-medium text-text-secondary">
                                Cheque details (required when amount &gt; 0)
                              </p>
                              <div className="space-y-1.5">
                                <label htmlFor="pay-cheque-no" className="block text-xs text-text-secondary">
                                  Cheque number <span className="text-danger">*</span>
                                </label>
                                <input
                                  id="pay-cheque-no"
                                  type="text"
                                  inputMode="numeric"
                                  value={chequeNumber}
                                  onChange={(e) => setChequeNumber(e.target.value)}
                                  placeholder="e.g. 102458"
                                  className={cn(textInput, 'font-mono')}
                                />
                              </div>
                              <div className="space-y-1.5">
                                <label htmlFor="pay-cheque-date" className="block text-xs text-text-secondary">
                                  Cheque date <span className="text-danger">*</span>
                                </label>
                                <input
                                  id="pay-cheque-date"
                                  type="date"
                                  value={chequeDate}
                                  onChange={(e) => setChequeDate(e.target.value)}
                                  className={textInput}
                                />
                                <p className="text-xs text-text-tertiary">Use a future date for post-dated cheques.</p>
                              </div>
                              <ChequeBankNameFields
                                bankSelect={chequeBankSelect}
                                customBankName={chequeBankCustom}
                                branchName={chequeBranchName}
                                onBankSelectChange={setChequeBankSelect}
                                onCustomBankNameChange={setChequeBankCustom}
                                onBranchNameChange={setChequeBranchName}
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-border bg-surface p-3.5">
                <span className="block text-xs text-text-secondary">Total allocated</span>
                <span className="font-display text-2xl font-bold tracking-wide tabular-nums text-text-primary">
                  {formatCurrency(wholesalePaidTotal)}
                </span>
              </div>
              <div
                className={cn(
                  'rounded-lg border p-3.5',
                  wholesaleBalanceDue > 0 ? 'border-danger-soft-border bg-danger-soft' : 'border-border bg-surface'
                )}
              >
                <span className="block text-xs text-text-secondary">Balance due</span>
                <span
                  className={cn(
                    'font-display text-2xl font-bold tracking-wide tabular-nums',
                    wholesaleBalanceDue > 0 ? 'text-danger' : 'text-text-primary'
                  )}
                >
                  {formatCurrency(wholesaleBalanceDue)}
                </span>
              </div>
            </div>

            {wholesalePaidTotal > grandTotal + 0.001 && (
              <p role="alert" className="text-sm font-medium text-danger">
                Total allocated exceeds invoice total. Reduce one or more amounts.
              </p>
            )}
          </>
        )}

        <div>
          <label htmlFor="pay-notes" className="mb-1.5 block text-sm font-medium text-text-secondary">
            Notes / reference
          </label>
          <input
            id="pay-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Bank slip #TXN-9021"
            className={textInput}
          />
        </div>

        {/* Phones: the footer holds only the main action; Print stays reachable here. */}
        <button
          type="button"
          disabled={isProcessing}
          onClick={() => window.print()}
          className="flex h-11 items-center gap-2 rounded-md px-2 text-sm font-medium text-text-secondary hover:bg-chrome-100 disabled:opacity-40 md:hidden"
        >
          <Printer aria-hidden className="size-4.5 text-chrome-500" />
          Print
        </button>
      </div>
    </ResponsiveDialog>
  );
}
