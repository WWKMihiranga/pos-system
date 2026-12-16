'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ArrowDownRight,
  ArrowUpRight,
  PlusCircle,
  DollarSign,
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
import { ResponsiveDialog } from '@/components/ui/ResponsiveDialog';
import { ChannelTag } from '@/components/ui/ChannelTag';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@/components/shadcn/alert-dialog';
import { cn } from '@/lib/utils';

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

  const tabs: Array<{ id: typeof activeTab; label: string }> = [
    { id: 'OVERVIEW', label: 'Overview' },
    { id: 'ADD', label: '+ Add' },
    { id: 'DROP', label: 'Cash Drop' },
    { id: 'RESET', label: 'Reset' },
  ];
  const fieldCls =
    'w-full rounded-md border border-border-strong bg-surface px-3 text-text-primary outline-none focus:border-ink focus:ring-3 focus:ring-ink/10';

  return (
    <>
    <ResponsiveDialog
      open
      onOpenChange={(next) => !next && onClose()}
      size="md"
      title={getTrayFullLabel(tray)}
      leading={<ChannelTag channel={tray} className="mt-0.5" />}
      footer={
        <>
          <Link
            href={getTrayLogsHref(tray)}
            onClick={onClose}
            className="mr-auto flex h-11 items-center gap-2 rounded-md px-2 text-sm font-semibold text-ink hover:bg-chrome-100 max-md:justify-center max-md:border max-md:border-border"
          >
            <History aria-hidden className="size-4 text-chrome-500" /> View detailed logs
          </Link>
          <Button variant="secondary" onClick={onClose} className="max-md:hidden">
            Close
          </Button>
        </>
      }
    >
        <div className="space-y-4">
          {successMessage && (
            <div role="status" className="flex items-center gap-2 rounded-md border border-ok-border bg-surface p-3 text-sm font-medium text-text-primary">
              <CheckCircle aria-hidden className="size-4.5 shrink-0 text-ok" />
              <span>{successMessage}</span>
            </div>
          )}
          {errorMessage && (
            <div role="alert" className="rounded-md border border-danger-soft-border bg-danger-soft p-3 text-sm font-medium text-danger">
              {errorMessage}
            </div>
          )}

          {/* Main Total Display Card */}
          <div className="space-y-1 rounded-lg bg-ink p-4 text-center text-white">
            <span className="block text-xs font-medium text-chrome-300">
              {tray === 'MAIN' ? 'Main Cash balance' : `Actual cash in ${getTrayFullLabel(tray)}`}
            </span>
            <span className="block font-display text-4xl font-bold tracking-wide tabular-nums">
              {formatCurrency(cashInTray)}
            </span>
            <span className="block text-2xs text-chrome-400">{getTrayContextLine(tray)}</span>
          </div>

          {/* Navigation Tabs */}
          <div role="tablist" aria-label="Cash actions" className="grid grid-cols-4 gap-1 rounded-lg bg-chrome-100 p-1">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={activeTab === t.id}
                onClick={() => setActiveTab(t.id)}
                className={cn(
                  'h-10 rounded-md px-1 text-sm font-medium whitespace-nowrap transition-colors pointer-coarse:h-11',
                  activeTab === t.id
                    ? 'bg-surface font-semibold text-ink shadow-xs'
                    : 'text-text-secondary hover:text-text-primary'
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          {activeTab === 'OVERVIEW' && (
            <div className="space-y-2 text-sm">
              <div className="flex min-h-12 items-center justify-between rounded-md border border-border bg-surface px-3">
                <span className="text-text-secondary flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-text-tertiary" /> Opening Cash Float
                </span>
                <span className="font-semibold text-text-primary tabular-nums">
                  {formatCurrency(drawerData.openingFloat)}
                </span>
              </div>

              <div className="flex min-h-12 items-center justify-between rounded-md border border-border bg-surface px-3">
                <span className="text-text-secondary flex items-center gap-2">
                  <ArrowDownRight className="w-4 h-4 text-success" /> Cash Sales Collected
                </span>
                <span className="font-semibold text-success tabular-nums">
                  +{formatCurrency(drawerData.cashSales)}
                </span>
              </div>

              <div className="flex min-h-12 items-center justify-between rounded-md border border-border bg-surface px-3">
                <span className="text-text-secondary flex items-center gap-2">
                  <PlusCircle className="w-4 h-4 text-central" /> Manual Cash Additions
                </span>
                <span className="font-semibold text-text-primary tabular-nums">
                  +{formatCurrency(drawerData.manualAdds || 0)}
                </span>
              </div>

              <div className="flex min-h-12 items-center justify-between rounded-md border border-border bg-surface px-3">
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
            <form onSubmit={handleRecordAdd} className="space-y-3.5 text-sm">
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
                <label className="mb-1.5 block text-sm font-medium text-text-secondary">
                  {tray === 'MAIN' ? 'Cash to add (Rs.)' : 'Amount to add to cash tray (Rs.)'}
                </label>
                <input
                  type="number"
                  value={cashAddInput}
                  onChange={(e) => setCashAddInput(e.target.value)}
                  placeholder="e.g. 5000"
                  inputMode="decimal"
                  className={cn(fieldCls, 'h-12 text-lg font-semibold tabular-nums')}
                  required
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-text-secondary">
                  Reason *
                </label>
                <textarea aria-label="Reason"
                  value={cashAddReason}
                  onChange={(e) => setCashAddReason(e.target.value)}
                  placeholder="e.g. Change float top-up, petty cash reimbursement"
                  rows={2}
                  className={cn(fieldCls, 'resize-none py-2.5 text-sm')}
                  required
                />
              </div>
              <Button type="submit" size="lg" className="w-full font-semibold" disabled={isSubmitting || !cashAddReason.trim() || !cashAddInput}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Adding cash...</span>
                  </>
                ) : (
                  <>
                    <PlusCircle className="w-4 h-4 text-chrome-300" />{' '}
                    <span>{tray === 'MAIN' ? 'Add to Main Cash' : 'Add to tray (from Main Cash)'}</span>
                  </>
                )}
              </Button>
            </form>
          )}

          {activeTab === 'DROP' && (
            <form onSubmit={handleRecordDrop} className="space-y-3.5 text-sm">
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
                    <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-md border border-border bg-surface p-3 has-checked:border-ink has-checked:ring-1 has-checked:ring-ink">
                      <input
                        type="radio"
                        name="cashDropDestination"
                        checked={cashDropDestination === 'MAIN'}
                        onChange={() => setCashDropDestination('MAIN')}
                        className="mt-1 size-4 accent-ink"
                      />
                      <span>
                        <span className="font-medium text-text-primary block">Main Cash</span>
                        <span className="text-text-tertiary">
                          Increases Main Cash physical cash ({formatCurrency(mainCashBalance)} now)
                        </span>
                      </span>
                    </label>
                    <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-md border border-border bg-surface p-3 has-checked:border-ink has-checked:ring-1 has-checked:ring-ink">
                      <input
                        type="radio"
                        name="cashDropDestination"
                        checked={cashDropDestination === 'OTHER'}
                        onChange={() => setCashDropDestination('OTHER')}
                        className="mt-1 size-4 accent-ink"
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
                <label className="mb-1.5 block text-sm font-medium text-text-secondary">
                  {isPosTray ? 'Amount to remove from tray (Rs.)' : 'Cash to withdraw (Rs.)'}
                </label>
                <input
                  type="number"
                  value={cashDropInput}
                  onChange={(e) => setCashDropInput(e.target.value)}
                  placeholder="e.g. 10000"
                  inputMode="decimal"
                  className={cn(fieldCls, 'h-12 text-lg font-semibold tabular-nums')}
                  required
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-text-secondary">
                  Reason *
                </label>
                <textarea aria-label="Reason"
                  value={cashDropReason}
                  onChange={(e) => setCashDropReason(e.target.value)}
                  placeholder="e.g. End-of-day safe deposit, excess cash to vault"
                  rows={2}
                  className={cn(fieldCls, 'resize-none py-2.5 text-sm')}
                  required
                />
              </div>
              <Button type="submit" size="lg" className="w-full font-semibold" disabled={isSubmitting || !cashDropReason.trim() || !cashDropInput}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Recording drop...</span>
                  </>
                ) : (
                  <>
                    <ArrowUpRight className="w-4 h-4 text-chrome-300" />
                    <span>Record Cash Drop</span>
                  </>
                )}
              </Button>
            </form>
          )}

          {activeTab === 'RESET' && (
            <form onSubmit={handleResetDrawer} className="space-y-3.5 text-sm">
              {tray === 'MAIN' && (
                <div className="space-y-2 rounded-md border border-warn-border bg-warn-soft p-3 text-sm leading-relaxed text-text-primary">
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
                <div className="space-y-2 rounded-md border border-warn-border bg-warn-soft p-3 text-sm leading-relaxed text-text-primary">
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
                <label className="mb-1.5 block text-sm font-medium text-text-secondary">
                  {tray === 'MAIN' ? 'Physical cash after reset (Rs.)' : 'Opening float after reset (Rs.)'}
                </label>
                <input
                  type="number"
                  value={resetFloatInput}
                  onChange={(e) => setResetFloatInput(e.target.value)}
                  placeholder="e.g. 25000"
                  inputMode="decimal"
                  className={cn(fieldCls, 'h-12 text-lg font-semibold tabular-nums')}
                  required
                />
              </div>
              <Button type="submit" variant="primary" size="lg" className="w-full font-semibold" disabled={isSubmitting || !resetFloatInput}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Resetting...</span>
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-4 h-4 text-chrome-300" />{' '}
                    <span>{tray === 'MAIN' ? 'Reset Main Cash' : 'Reset Drawer for New Day'}</span>
                  </>
                )}
              </Button>
            </form>
          )}
        </div>

    </ResponsiveDialog>

      <AlertDialog open={showMainResetWarning} onOpenChange={setShowMainResetWarning}>
        <AlertDialogContent className="gap-0 p-0 sm:max-w-sm">
          <div className="flex items-start gap-3 border-b border-border p-5">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-warn-border bg-surface">
              <AlertTriangle aria-hidden className="size-5 text-warn" />
            </div>
            <div className="min-w-0">
              <AlertDialogTitle className="text-base font-semibold text-text-primary">
                Reset Main Cash?
              </AlertDialogTitle>
              <AlertDialogDescription className="mt-1 text-sm leading-relaxed text-text-secondary">
                This will set physical Main Cash to{' '}
                <strong className="text-text-primary tabular-nums">
                  {formatCurrency(resetFloatPreview)}
                </strong>{' '}
                (cash now{' '}
                <strong className="text-text-primary tabular-nums">
                  {formatCurrency(cashInTray)}
                </strong>
                ). Session cash counters reset; audit logs remain. This cannot be undone from this screen.
              </AlertDialogDescription>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 p-4 sm:flex sm:justify-end">
            <Button type="button" variant="secondary" onClick={() => setShowMainResetWarning(false)} autoFocus>
              Cancel
            </Button>
            <Button type="button" variant="danger" disabled={isSubmitting} onClick={executeResetDrawer}>
              {isSubmitting ? (
                <>
                  <Loader2 aria-hidden className="size-4 animate-spin" />
                  <span>Resetting Main Cash...</span>
                </>
              ) : (
                <>
                  <RotateCcw aria-hidden className="size-4" />
                  <span>Yes, reset Main Cash</span>
                </>
              )}
            </Button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
