'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  X,
  Wallet,
  ArrowDownRight,
  ArrowUpRight,
  PlusCircle,
  DollarSign,
  Check,
  CheckCircle,
  RotateCcw,
  History,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import { formatCurrency } from '@/lib/pricing-engine';
import {
  CashDrawerData,
  CashDropDestination,
  TrayType,
  addCashFromMainToPosTray,
  dropCashFromPosTray,
  getCashDrawerData,
  getDrawerTotal,
  refreshCashDrawerCache,
  recordCashAdd,
  recordCashDrop,
  resetCashDrawer,
  resetPosCashDrawerWithMainSync,
  subscribeCashDrawer,
} from '@/lib/cash-drawer';
import { getTrayContextLine, getTrayFullLabel, getTrayLogsHref } from '@/lib/cash-drawer-labels';
import { Button } from '@/components/ui/Button';

interface CashDrawerModalProps {
  onClose: () => void;
  tray?: TrayType;
  initialTab?: 'OVERVIEW' | 'ADD' | 'DROP' | 'RESET';
  initialAddAmount?: number;
  initialAddReason?: string;
}

export function CashDrawerModal({
  onClose,
  tray = 'RETAIL',
  initialTab = 'OVERVIEW',
  initialAddAmount,
  initialAddReason,
}: CashDrawerModalProps) {
  const [drawerData, setDrawerData] = useState<CashDrawerData>(getCashDrawerData(tray));
  const [resetFloatInput, setResetFloatInput] = useState<string>(drawerData.openingFloat.toString());
  const [cashDropInput, setCashDropInput] = useState<string>('');
  const [cashDropReason, setCashDropReason] = useState<string>('');
  const [cashAddInput, setCashAddInput] = useState<string>(
    initialAddAmount ? initialAddAmount.toFixed(2) : ''
  );
  const [cashAddReason, setCashAddReason] = useState<string>(initialAddReason ?? '');
  const [cashDropDestination, setCashDropDestination] = useState<CashDropDestination>('MAIN');
  const [mainCashBalance, setMainCashBalance] = useState<number>(getDrawerTotal(getCashDrawerData('MAIN')));
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'ADD' | 'DROP' | 'RESET'>(initialTab);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showMainResetWarning, setShowMainResetWarning] = useState(false);

  const isPosTray = tray === 'RETAIL' || tray === 'WHOLESALE';

  useEffect(() => {
    setDrawerData(getCashDrawerData(tray));
    setMainCashBalance(getDrawerTotal(getCashDrawerData('MAIN')));
    if (tray === 'MAIN') {
      void refreshCashDrawerCache().catch(console.error);
    }
    const unsubscribe = subscribeCashDrawer((update) => {
      if (update.tray === tray) {
        setDrawerData(update.data);
      }
      if (update.tray === 'MAIN' || update.logsUpdated) {
        setMainCashBalance(getDrawerTotal(getCashDrawerData('MAIN')));
      }
    });
    return () => unsubscribe();
  }, [tray]);

  const cashInTray = getDrawerTotal(drawerData);
  const totalInTray = cashInTray;
  const resetFloatPreview = parseFloat(resetFloatInput) || 0;
  const resetMainDelta = isPosTray ? cashInTray - resetFloatPreview : 0;

  const executeResetDrawer = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    const floatVal = parseFloat(resetFloatInput) || 0;
    const note = `${getTrayFullLabel(tray)} reset`;

    setIsSubmitting(true);
    try {
      if (isPosTray) {
        const result = await resetPosCashDrawerWithMainSync(tray, floatVal, note);
        if (!result.success) {
          setErrorMessage(result.error);
          return;
        }
        setDrawerData(result.data);
        let msg = `Successfully reset ${getTrayFullLabel(tray)} with ${formatCurrency(floatVal)} opening float.`;
        if (result.mainCashDelta && result.mainCashDelta > 0) {
          msg += ` Main Cash increased by ${formatCurrency(result.mainCashDelta)}.`;
        } else if (result.mainCashDelta && result.mainCashDelta < 0) {
          msg += ` Main Cash decreased by ${formatCurrency(Math.abs(result.mainCashDelta))}.`;
        }
        setSuccessMessage(msg);
      } else {
        const updated = await resetCashDrawer(floatVal, tray, note);
        setDrawerData(updated);
        setSuccessMessage(`Successfully reset Main Cash with ${formatCurrency(floatVal)} balance.`);
      }
      setResetFloatInput('');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Reset failed');
      return;
    } finally {
      setIsSubmitting(false);
      setShowMainResetWarning(false);
    }
    setTimeout(() => setSuccessMessage(null), 5000);
  };

  const handleResetDrawer = (e: React.FormEvent) => {
    e.preventDefault();
    if (tray === 'MAIN') {
      setShowMainResetWarning(true);
      return;
    }
    void executeResetDrawer();
  };

  const handleRecordAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    const addVal = parseFloat(cashAddInput) || 0;
    const reason = cashAddReason.trim();
    if (addVal <= 0 || !reason) return;

    setIsSubmitting(true);
    try {
      if (isPosTray) {
        const result = await addCashFromMainToPosTray(tray, addVal, reason);
        if (!result.success) {
          setErrorMessage(result.error);
          return;
        }
        setDrawerData(result.to);
        setSuccessMessage(
          `Successfully moved ${formatCurrency(addVal)} from Main Cash to ${getTrayFullLabel(tray)}.`
        );
      } else {
        const updated = await recordCashAdd(addVal, tray, reason);
        setDrawerData(updated);
        setSuccessMessage(`Successfully added ${formatCurrency(addVal)} to Main Cash.`);
      }
      setCashAddInput('');
      setCashAddReason('');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not add cash');
      return;
    } finally {
      setIsSubmitting(false);
    }
    setTimeout(() => setSuccessMessage(null), 5000);
  };

  const handleRecordDrop = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    const dropVal = parseFloat(cashDropInput) || 0;
    const reason = cashDropReason.trim();
    if (dropVal <= 0 || !reason) return;

    setIsSubmitting(true);
    try {
      if (isPosTray) {
        const result = await dropCashFromPosTray(tray, dropVal, reason, cashDropDestination);
        if (!result.success) {
          setErrorMessage(result.error);
          return;
        }
        setDrawerData(result.data);
        setSuccessMessage(
          cashDropDestination === 'MAIN'
            ? `Successfully deposited ${formatCurrency(dropVal)} from ${getTrayFullLabel(tray)} to Main Cash.`
            : `Successfully recorded ${formatCurrency(dropVal)} removed from ${getTrayFullLabel(tray)}.`
        );
      } else {
        const updated = await recordCashDrop(dropVal, tray, reason);
        setDrawerData(updated);
        setSuccessMessage(`Successfully withdrew ${formatCurrency(dropVal)} from Main Cash.`);
      }
      setCashDropInput('');
      setCashDropReason('');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not record drop');
      return;
    } finally {
      setIsSubmitting(false);
    }
    setTimeout(() => setSuccessMessage(null), 5000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-surface border border-border rounded-lg w-full max-w-md overflow-hidden shadow-float">
        {/* Header */}
        <div className="p-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-accent" />
            <h2 className="text-base font-semibold text-text-primary tracking-wide">
              {getTrayFullLabel(tray)}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-sm hover:bg-surface-hover text-text-tertiary hover:text-text-primary flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4">
          {successMessage && (
            <div className="bg-success-soft border border-success-soft-border text-success text-xs font-semibold p-2.5 rounded-sm flex items-center gap-2">
              <CheckCircle className="w-4 h-4 shrink-0 text-success" />
              <span>{successMessage}</span>
            </div>
          )}
          {errorMessage && (
            <div className="bg-danger-soft border border-danger-soft-border text-danger text-xs font-semibold p-2.5 rounded-sm">
              {errorMessage}
            </div>
          )}

          {/* Main Total Display Card */}
          <div className="bg-accent-soft p-4 rounded-md border border-accent-soft-border text-center space-y-1">
            <span className="text-xs font-medium text-text-secondary block">
              {tray === 'MAIN' ? 'Main Cash balance' : `Actual cash in ${getTrayFullLabel(tray)}`}
            </span>
            <span className="text-3xl font-bold text-accent tabular-nums block">
              {formatCurrency(cashInTray)}
            </span>
            <span className="text-3xs text-text-tertiary block">{getTrayContextLine(tray)}</span>
          </div>

          {/* Navigation Tabs */}
          <div className="flex border-b border-border text-xs font-medium overflow-x-auto">
            <button
              onClick={() => setActiveTab('OVERVIEW')}
              className={`flex-1 min-w-[75px] py-2 text-center border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'OVERVIEW'
                  ? 'border-accent text-accent font-semibold'
                  : 'border-transparent text-text-secondary hover:text-text-primary'
              }`}
            >
              Overview
            </button>
            <button
              onClick={() => setActiveTab('ADD')}
              className={`flex-1 min-w-[75px] py-2 text-center border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'ADD'
                  ? 'border-accent text-accent font-semibold'
                  : 'border-transparent text-text-secondary hover:text-text-primary'
              }`}
            >
              + Add
            </button>
            <button
              onClick={() => setActiveTab('DROP')}
              className={`flex-1 min-w-[75px] py-2 text-center border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'DROP'
                  ? 'border-accent text-accent font-semibold'
                  : 'border-transparent text-text-secondary hover:text-text-primary'
              }`}
            >
              Cash Drop
            </button>
            <button
              onClick={() => setActiveTab('RESET')}
              className={`flex-1 min-w-[85px] py-2 text-center border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'RESET'
                  ? 'border-accent text-accent font-semibold'
                  : 'border-transparent text-text-secondary hover:text-text-primary'
              }`}
            >
              Reset
            </button>
          </div>

          {/* Tab Content */}
          {activeTab === 'OVERVIEW' && (
            <div className="space-y-2 text-xs pt-1">
              <div className="flex justify-between items-center p-2 rounded-sm bg-canvas border border-border">
                <span className="text-text-secondary flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-text-tertiary" /> Opening Cash Float
                </span>
                <span className="font-semibold text-text-primary tabular-nums">
                  {formatCurrency(drawerData.openingFloat)}
                </span>
              </div>

              <div className="flex justify-between items-center p-2 rounded-sm bg-canvas border border-border">
                <span className="text-text-secondary flex items-center gap-2">
                  <ArrowDownRight className="w-4 h-4 text-success" /> Cash Sales Collected
                </span>
                <span className="font-semibold text-success tabular-nums">
                  +{formatCurrency(drawerData.cashSales)}
                </span>
              </div>

              <div className="flex justify-between items-center p-2 rounded-sm bg-canvas border border-border">
                <span className="text-text-secondary flex items-center gap-2">
                  <PlusCircle className="w-4 h-4 text-accent" /> Manual Cash Additions
                </span>
                <span className="font-semibold text-accent tabular-nums">
                  +{formatCurrency(drawerData.manualAdds || 0)}
                </span>
              </div>

              <div className="flex justify-between items-center p-2 rounded-sm bg-canvas border border-border">
                <span className="text-text-secondary flex items-center gap-2">
                  <ArrowUpRight className="w-4 h-4 text-danger" /> Safe Cash Drops
                </span>
                <span className="font-semibold text-danger tabular-nums">
                  -{formatCurrency(drawerData.cashDrops)}
                </span>
              </div>
            </div>
          )}

          {activeTab === 'ADD' && (
            <form onSubmit={handleRecordAdd} className="space-y-3 pt-1 text-xs">
              {tray === 'MAIN' && (
                <p className="text-text-secondary leading-relaxed">
                  Adds physical cash to the Main Cash register.
                </p>
              )}
              {isPosTray && (
                <p className="text-text-secondary leading-relaxed">
                  Cash is taken from{' '}
                  <strong className="text-text-primary">Main Cash</strong> (physical cash{' '}
                  <span className="tabular-nums font-semibold">{formatCurrency(mainCashBalance)}</span>
                  ).
                </p>
              )}
              <div>
                <label className="text-text-secondary block mb-1 font-medium">
                  {tray === 'MAIN' ? 'Cash to add (Rs.)' : 'Amount to add to cash tray (Rs.)'}
                </label>
                <input
                  type="number"
                  value={cashAddInput}
                  onChange={(e) => setCashAddInput(e.target.value)}
                  placeholder="e.g. 5000"
                  className="w-full bg-canvas border border-border text-base font-semibold text-text-primary px-3 py-2 rounded-sm outline-none focus:border-accent tabular-nums"
                  required
                />
              </div>
              <div>
                <label className="text-text-secondary block mb-1 font-medium">
                  Reason *
                </label>
                <textarea
                  value={cashAddReason}
                  onChange={(e) => setCashAddReason(e.target.value)}
                  placeholder="e.g. Change float top-up, petty cash reimbursement"
                  rows={2}
                  className="w-full bg-canvas border border-border text-sm text-text-primary px-3 py-2 rounded-sm outline-none focus:border-accent resize-none"
                  required
                />
              </div>
              <Button type="submit" className="w-full font-semibold" disabled={isSubmitting || !cashAddReason.trim() || !cashAddInput}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Adding cash...</span>
                  </>
                ) : (
                  <>
                    <PlusCircle className="w-4 h-4" />{' '}
                    <span>{tray === 'MAIN' ? 'Add to Main Cash' : 'Add to tray (from Main Cash)'}</span>
                  </>
                )}
              </Button>
            </form>
          )}

          {activeTab === 'DROP' && (
            <form onSubmit={handleRecordDrop} className="space-y-3 pt-1 text-xs">
              {tray === 'MAIN' && (
                <p className="text-text-secondary leading-relaxed">
                  Withdraws physical cash (available{' '}
                  <span className="tabular-nums font-semibold">{formatCurrency(cashInTray)}</span>).
                </p>
              )}
              {isPosTray && (
                <div>
                  <span className="text-text-secondary block mb-1.5 font-medium">Send removed cash to</span>
                  <div className="flex flex-col gap-2">
                    <label className="flex items-start gap-2 p-2 rounded-sm border border-border bg-canvas cursor-pointer">
                      <input
                        type="radio"
                        name="cashDropDestination"
                        checked={cashDropDestination === 'MAIN'}
                        onChange={() => setCashDropDestination('MAIN')}
                        className="mt-0.5"
                      />
                      <span>
                        <span className="font-medium text-text-primary block">Main Cash</span>
                        <span className="text-text-tertiary">
                          Increases Main Cash physical cash ({formatCurrency(mainCashBalance)} now)
                        </span>
                      </span>
                    </label>
                    <label className="flex items-start gap-2 p-2 rounded-sm border border-border bg-canvas cursor-pointer">
                      <input
                        type="radio"
                        name="cashDropDestination"
                        checked={cashDropDestination === 'OTHER'}
                        onChange={() => setCashDropDestination('OTHER')}
                        className="mt-0.5"
                      />
                      <span>
                        <span className="font-medium text-text-primary block">Other</span>
                        <span className="text-text-tertiary">
                          Bank, vault, or external — tray only; Main Cash unchanged
                        </span>
                      </span>
                    </label>
                  </div>
                </div>
              )}
              <div>
                <label className="text-text-secondary block mb-1 font-medium">
                  {isPosTray ? 'Amount to remove from tray (Rs.)' : 'Cash to withdraw (Rs.)'}
                </label>
                <input
                  type="number"
                  value={cashDropInput}
                  onChange={(e) => setCashDropInput(e.target.value)}
                  placeholder="e.g. 10000"
                  className="w-full bg-canvas border border-border text-base font-semibold text-text-primary px-3 py-2 rounded-sm outline-none focus:border-accent tabular-nums"
                  required
                />
              </div>
              <div>
                <label className="text-text-secondary block mb-1 font-medium">
                  Reason *
                </label>
                <textarea
                  value={cashDropReason}
                  onChange={(e) => setCashDropReason(e.target.value)}
                  placeholder="e.g. End-of-day safe deposit, excess cash to vault"
                  rows={2}
                  className="w-full bg-canvas border border-border text-sm text-text-primary px-3 py-2 rounded-sm outline-none focus:border-accent resize-none"
                  required
                />
              </div>
              <Button type="submit" className="w-full font-semibold" disabled={isSubmitting || !cashDropReason.trim() || !cashDropInput}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Recording drop...</span>
                  </>
                ) : (
                  <>
                    <ArrowUpRight className="w-4 h-4" />
                    <span>Record Cash Drop</span>
                  </>
                )}
              </Button>
            </form>
          )}

          {activeTab === 'RESET' && (
            <form onSubmit={handleResetDrawer} className="space-y-3 pt-1 text-xs">
              {tray === 'MAIN' && (
                <div className="bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 p-2.5 rounded-sm text-xs leading-relaxed space-y-2">
                  <p>
                    <strong>Reset Main Cash</strong> sets physical cash to the amount below and clears
                    session cash counters. Retail and wholesale trays are not changed.
                  </p>
                  <p>
                    Current cash:{' '}
                    <strong className="tabular-nums">{formatCurrency(cashInTray)}</strong>
                    {' · '}
                    After reset:{' '}
                    <strong className="tabular-nums">{formatCurrency(resetFloatPreview)}</strong>
                  </p>
                </div>
              )}
              {isPosTray && (
                <div className="bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 p-2.5 rounded-sm text-xs leading-relaxed space-y-2">
                  <p>
                    <strong>Start New Day / Reset Drawer:</strong> Clears sales, manual adds, and drops
                    for a fresh session. Opening float is set to the amount below.
                  </p>
                  <p>
                    Tray now: <strong className="tabular-nums">{formatCurrency(totalInTray)}</strong>
                    {' · '}
                    After reset float:{' '}
                    <strong className="tabular-nums">{formatCurrency(resetFloatPreview)}</strong>
                  </p>
                  {resetMainDelta > 0 && (
                    <p>
                      Main Cash will <strong>increase</strong> by{' '}
                      <strong className="tabular-nums">{formatCurrency(resetMainDelta)}</strong>{' '}
                      (surplus moved from tray).
                    </p>
                  )}
                  {resetMainDelta < 0 && (
                    <p>
                      Main Cash will <strong>decrease</strong> by{' '}
                      <strong className="tabular-nums">{formatCurrency(Math.abs(resetMainDelta))}</strong>{' '}
                      (top-up from Main Cash to reach float).
                    </p>
                  )}
                  {resetMainDelta === 0 && (
                    <p>No Main Cash movement — tray matches the new opening float.</p>
                  )}
                </div>
              )}
              <div>
                <label className="text-text-secondary block mb-1 font-medium">
                  {tray === 'MAIN' ? 'Physical cash after reset (Rs.)' : 'Opening float after reset (Rs.)'}
                </label>
                <input
                  type="number"
                  value={resetFloatInput}
                  onChange={(e) => setResetFloatInput(e.target.value)}
                  placeholder="e.g. 25000"
                  className="w-full bg-canvas border border-border text-base font-semibold text-text-primary px-3 py-2 rounded-sm outline-none focus:border-accent tabular-nums"
                  required
                />
              </div>
              <Button type="submit" variant="primary" className="w-full font-semibold" disabled={isSubmitting || !resetFloatInput}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Resetting...</span>
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-4 h-4" />{' '}
                    <span>{tray === 'MAIN' ? 'Reset Main Cash' : 'Reset Drawer for New Day'}</span>
                  </>
                )}
              </Button>
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-border flex items-center justify-between">
          <Link
            href={getTrayLogsHref(tray)}
            onClick={onClose}
            className="text-xs font-semibold text-accent hover:underline flex items-center gap-1.5"
          >
            <History className="w-3.5 h-3.5" /> View detailed logs
          </Link>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>

      {showMainResetWarning && (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4">
          <div
            className="bg-surface border border-border rounded-lg w-full max-w-sm overflow-hidden shadow-float"
            role="alertdialog"
            aria-labelledby="main-reset-title"
            aria-describedby="main-reset-desc"
          >
            <div className="p-4 border-b border-border flex items-start gap-3">
              <div className="p-2 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 id="main-reset-title" className="text-sm font-semibold text-text-primary">
                  Reset Main Cash?
                </h3>
                <p id="main-reset-desc" className="text-xs text-text-secondary mt-1 leading-relaxed">
                  This will set physical Main Cash to{' '}
                  <strong className="text-text-primary tabular-nums">
                    {formatCurrency(resetFloatPreview)}
                  </strong>{' '}
                  (cash now{' '}
                  <strong className="text-text-primary tabular-nums">
                    {formatCurrency(cashInTray)}
                  </strong>
                  ). Session cash counters reset; audit logs remain. This cannot be undone from this screen.
                </p>
              </div>
            </div>
            <div className="p-4 flex gap-2 justify-end">
              <Button type="button" variant="ghost" onClick={() => setShowMainResetWarning(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={isSubmitting}
                onClick={executeResetDrawer}
                className="bg-amber-600 hover:bg-amber-700 border-amber-600 font-semibold"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Resetting Main Cash...</span>
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-4 h-4" />
                    <span>Yes, reset Main Cash</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}




