'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle, Loader2 } from 'lucide-react';
import { formatCurrency } from '@/lib/pricing-engine';
import {
  CASH_TRAY_OPTIONS,
  TrayType,
  getCashDrawerData,
  getDrawerTotal,
  refreshCashDrawerCache,
  subscribeCashDrawer,
  transferCashBetweenTrays,
} from '@/lib/cash-drawer';
import { getTrayFullLabel } from '@/lib/cash-drawer-labels';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';

interface CashTrayTransferFormProps {
  embedded?: boolean;
}

export function CashTrayTransferForm({ embedded = false }: CashTrayTransferFormProps) {
  const [fromTray, setFromTray] = useState<TrayType>('MAIN');
  const [toTray, setToTray] = useState<TrayType>('RETAIL');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [balances, setBalances] = useState<Record<TrayType, number>>({
    RETAIL: getDrawerTotal(getCashDrawerData('RETAIL')),
    WHOLESALE: getDrawerTotal(getCashDrawerData('WHOLESALE')),
    MAIN: getDrawerTotal(getCashDrawerData('MAIN')),
  });

  const refreshBalances = () => {
    setBalances({
      RETAIL: getDrawerTotal(getCashDrawerData('RETAIL')),
      WHOLESALE: getDrawerTotal(getCashDrawerData('WHOLESALE')),
      MAIN: getDrawerTotal(getCashDrawerData('MAIN')),
    });
  };

  useEffect(() => {
    void refreshCashDrawerCache().then(refreshBalances).catch(console.error);
    return subscribeCashDrawer(() => refreshBalances());
  }, []);

  const fromBalance = balances[fromTray];
  const destinationOptions = useMemo(
    () => CASH_TRAY_OPTIONS.filter((tray) => tray !== fromTray),
    [fromTray]
  );

  useEffect(() => {
    if (!destinationOptions.includes(toTray)) {
      setToTray(destinationOptions[0] ?? 'RETAIL');
    }
  }, [destinationOptions, toTray]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setIsSubmitting(true);

    const parsedAmount = parseFloat(amount);
    const result = await transferCashBetweenTrays(fromTray, toTray, parsedAmount, reason);

    if (!result.success) {
      setError(result.error);
      setIsSubmitting(false);
      return;
    }

    refreshBalances();
    setAmount('');
    setReason('');
    setSuccess(
      `Successfully transferred ${formatCurrency(parsedAmount)} from ${getTrayFullLabel(fromTray)} to ${getTrayFullLabel(toTray)}.`
    );
    setIsSubmitting(false);
  };

  const form = (
    <div className="space-y-4">
      {error && (
        <div className="bg-danger-soft border border-danger-soft-border text-danger text-xs p-2.5 rounded-sm">
          {error}
        </div>
      )}

      {success && (
        <div className="bg-success-soft border border-success-soft-border text-success text-xs p-2.5 rounded-sm flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" />
          {success}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3 text-xs max-w-lg">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-text-secondary block mb-1 font-medium">From</label>
            <Select aria-label="From" value={fromTray} onChange={(e) => setFromTray(e.target.value as TrayType)}>
              {CASH_TRAY_OPTIONS.map((tray) => (
                <option key={tray} value={tray}>
                  {getTrayFullLabel(tray)}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="text-text-secondary block mb-1 font-medium">To</label>
            <Select aria-label="To" value={toTray} onChange={(e) => setToTray(e.target.value as TrayType)}>
              {destinationOptions.map((tray) => (
                <option key={tray} value={tray}>
                  {getTrayFullLabel(tray)}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div>
          <label className="text-text-secondary block mb-1 font-medium">Amount (Rs.)</label>
          <Input aria-label="Amount (Rs.)"
            type="number"
            min={1}
            step={1}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="e.g. 25000"
            required
          />
          <p className="text-2xs text-text-tertiary mt-1">
            Available in {getTrayFullLabel(fromTray)}: {formatCurrency(fromBalance)}
          </p>
        </div>

        <div>
          <label className="text-text-secondary block mb-1 font-medium">Reason</label>
          <Input aria-label="Reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Short note for the log"
            required
          />
        </div>

        <Button type="submit" disabled={isSubmitting || fromTray === toTray || !amount || !reason.trim()}>
          {isSubmitting ? (
            <div className="flex items-center gap-1.5">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Transferring…</span>
            </div>
          ) : (
            'Transfer cash'
          )}
        </Button>
      </form>
    </div>
  );

  if (embedded) {
    return form;
  }

  return <Card className="p-5">{form}</Card>;
}
