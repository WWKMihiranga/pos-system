'use client';

import React, { useMemo, useState, useRef, useEffect } from 'react';
import { X, Banknote, Printer, CheckCircle, FileCheck, Loader2 } from 'lucide-react';
import { PaymentMethod, SalePaymentLine } from '@/types';
import { formatCurrency } from '@/lib/pricing-engine';
import {
  WHOLESALE_PAYMENT_METHODS,
  type WholesaleCheckoutMethod,
  resolveSalePaymentMethodFromLines,
  sumPaymentLines,
} from '@/lib/sale-payment-lines';
import { Button } from '@/components/ui/Button';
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

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-surface border border-border rounded-lg w-full max-w-xl overflow-hidden shadow-float relative">
        {/* Loading overlay with spinner while completing sale / generating invoice */}
        {isProcessing && (
          <div className="absolute inset-0 bg-surface/85 backdrop-blur-[2px] z-30 flex flex-col items-center justify-center p-6 text-center animate-in fade-in duration-200">
            <div className="w-12 h-12 rounded-full bg-accent/10 border border-accent/20 flex items-center justify-center text-accent mb-3 shadow-sm">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
            <h3 className="text-sm font-semibold text-text-primary">
              {mode === 'WHOLESALE' ? 'Generating wholesale invoice…' : 'Completing retail sale…'}
            </h3>
            <p className="text-xs text-text-secondary mt-1 max-w-xs">
              Recording transaction and preparing invoice preview. Please wait…
            </p>
          </div>
        )}

        <div className="p-4 border-b border-border flex items-center justify-between">
          <h2 className="text-base font-semibold text-text-primary">
            Complete {mode === 'RETAIL' ? 'retail sale' : 'wholesale invoice'}
          </h2>
          <button
            onClick={onClose}
            disabled={isProcessing}
            className="w-8 h-8 rounded-sm hover:bg-surface-hover text-text-tertiary hover:text-text-primary flex items-center justify-center transition-colors shrink-0 disabled:opacity-40 disabled:pointer-events-none"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
          <div className="bg-accent-soft p-4 rounded-md border border-accent-soft-border flex items-center justify-between">
            <div>
              <span className="text-xs font-medium text-text-secondary block">Total payable</span>
              <span className="text-2xl font-semibold text-accent tabular-nums">
                {formatCurrency(grandTotal)}
              </span>
            </div>
            {mode === 'WHOLESALE' && customerName && (
              <div className="text-right">
                <span className="text-2xs text-text-secondary block">Customer</span>
                <span className="text-sm font-medium text-text-primary">{customerName}</span>
              </div>
            )}
          </div>

          {mode === 'RETAIL' ? (
            <>
              <div className="space-y-2.5">
                <label className="text-xs font-medium text-text-secondary block">Cash received</label>
                <input
                  type="number"
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(parseFloat(e.target.value) || 0)}
                  className="w-full bg-canvas border border-border text-xl font-semibold text-text-primary px-3.5 py-2.5 rounded-md outline-none focus:border-accent tabular-nums"
                />
                <div className="flex flex-wrap gap-1.5">
                  {Array.from(new Set(quickCashPresets)).map((preset, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setPaidAmount(preset)}
                      className="px-2.5 py-1.5 rounded-sm bg-surface-hover hover:bg-accent-soft hover:text-accent border border-border text-text-secondary text-xs font-medium tabular-nums transition-colors"
                    >
                      {formatCurrency(preset)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-md bg-canvas border border-border">
                <div>
                  <span className="text-2xs text-text-secondary block">Change due</span>
                  <span className="text-lg font-semibold text-text-primary tabular-nums">
                    {formatCurrency(changeDue)}
                  </span>
                </div>
                <div>
                  <span className="text-2xs text-text-secondary block">Balance due</span>
                  <span
                    className={cn(
                      'text-lg font-semibold tabular-nums',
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
                <label className="text-xs font-medium text-text-secondary block mb-1">
                  Payment methods
                </label>
                <p className="text-2xs text-text-tertiary mb-3 leading-relaxed">
                  Tick each method the customer uses on this invoice. Only selected methods show an
                  amount field.
                </p>
                <div className="space-y-2">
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
                          'rounded-sm border bg-canvas overflow-hidden',
                          enabled ? 'border-accent/40' : 'border-border'
                        )}
                      >
                        <label className="flex items-center gap-2.5 p-2.5 cursor-pointer hover:bg-surface-hover/50">
                          <input
                            type="checkbox"
                            checked={enabled}
                            onChange={(e) => toggleWholesaleMethod(method, e.target.checked)}
                            className="rounded border-border"
                          />
                          <Icon className="w-4 h-4 text-text-tertiary shrink-0" />
                          <span className="text-xs font-medium text-text-primary">{meta.label}</span>
                        </label>
                        {enabled && (
                          <div className="px-2.5 pb-2.5 pt-0 space-y-2.5 border-t border-border/60">
                            <div className="flex items-center gap-2 pt-2">
                              <label className="text-2xs text-text-secondary shrink-0 w-14">Amount</label>
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                value={wholesaleAmounts[method] || ''}
                                onChange={(e) =>
                                  setWholesaleMethodAmount(method, parseFloat(e.target.value) || 0)
                                }
                                placeholder="0"
                                className="flex-1 min-w-0 bg-surface border border-border text-sm font-semibold text-text-primary px-2.5 py-1.5 rounded-sm outline-none focus:border-accent tabular-nums"
                              />
                              {remaining > 0 && (
                                <button
                                  type="button"
                                  onClick={() => fillRemainingOnMethod(method)}
                                  className="text-2xs font-semibold text-accent hover:underline shrink-0 whitespace-nowrap"
                                >
                                  +{formatCurrency(remaining)}
                                </button>
                              )}
                            </div>
                            {method === 'CHEQUE' && (
                              <div className="space-y-2.5 p-2.5 rounded-sm bg-surface border border-border">
                                <p className="text-2xs font-medium text-text-secondary">
                                  Cheque details (required when amount &gt; 0)
                                </p>
                                <div className="space-y-1.5">
                                  <label className="text-2xs text-text-secondary block">
                                    Cheque number <span className="text-danger">*</span>
                                  </label>
                                  <input
                                    type="text"
                                    value={chequeNumber}
                                    onChange={(e) => setChequeNumber(e.target.value)}
                                    placeholder="e.g. 102458"
                                    className="w-full bg-canvas border border-border text-sm text-text-primary px-3 py-2 rounded-sm outline-none focus:border-accent font-mono"
                                  />
                                </div>
                                <div className="space-y-1.5">
                                  <label className="text-2xs text-text-secondary block">
                                    Cheque date <span className="text-danger">*</span>
                                  </label>
                                  <input
                                    type="date"
                                    value={chequeDate}
                                    onChange={(e) => setChequeDate(e.target.value)}
                                    className="w-full bg-canvas border border-border text-sm text-text-primary px-3 py-2 rounded-sm outline-none focus:border-accent"
                                  />
                                  <p className="text-2xs text-text-tertiary">
                                    Use a future date for post-dated cheques.
                                  </p>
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

              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-md bg-canvas border border-border">
                <div>
                  <span className="text-2xs text-text-secondary block">Total allocated</span>
                  <span className="text-lg font-semibold text-text-primary tabular-nums">
                    {formatCurrency(wholesalePaidTotal)}
                  </span>
                </div>
                <div>
                  <span className="text-2xs text-text-secondary block">Balance due</span>
                  <span
                    className={cn(
                      'text-lg font-semibold tabular-nums',
                      wholesaleBalanceDue > 0 ? 'text-danger' : 'text-text-primary'
                    )}
                  >
                    {formatCurrency(wholesaleBalanceDue)}
                  </span>
                </div>
              </div>

              {wholesalePaidTotal > grandTotal + 0.001 && (
                <p className="text-xs text-danger font-medium">
                  Total allocated exceeds invoice total. Reduce one or more amounts.
                </p>
              )}

            </>
          )}

          <div>
            <label className="text-xs font-medium text-text-secondary block mb-1.5">
              Notes / reference
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Bank slip #TXN-9021"
              className="w-full bg-canvas border border-border text-sm text-text-primary px-3 py-2 rounded-sm outline-none focus:border-accent"
            />
          </div>
        </div>

        <div className="p-4 border-t border-border flex items-center justify-between">
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => window.print()}
            className="flex items-center gap-1.5 px-3 py-2 rounded-sm hover:bg-surface-hover text-text-secondary text-xs font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none"
          >
            <Printer className="w-4 h-4" />
            Print
          </button>

          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={onClose} disabled={isProcessing}>
              Cancel
            </Button>
            <Button onClick={handleConfirm} disabled={isProcessing || !canConfirm}>
              {isProcessing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>{mode === 'WHOLESALE' ? 'Generating invoice…' : 'Completing sale…'}</span>
                </>
              ) : (
                <>
                  <CheckCircle className="w-4 h-4 shrink-0" />
                  <span>Complete sale</span>
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
