'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Wallet, ArrowLeftRight, History, Landmark, ChevronRight, FileCheck } from 'lucide-react';
import { formatCurrency } from '@/lib/pricing-engine';
import {
  CASH_TRAY_OPTIONS,
  CashDrawerData,
  CashDrawerLogEntry,
  TrayType,
  getCashDrawerData,
  getDrawerTotal,
  getMainCashSummary,
  getMainCashOnlyLogs,
  getTransferLogs,
  isTransferLogType,
  refreshCashDrawerCache,
  subscribeCashDrawer,
} from '@/lib/cash-drawer';
import { getTrayFullLabel } from '@/lib/cash-drawer-labels';
import { CashDrawerModal } from '@/components/pos/CashDrawerModal';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Pagination } from '@/components/ui/Pagination';
import { usePagination } from '@/hooks/use-pagination';
import { CashTrayTransferForm } from '@/components/cash/CashTrayTransferForm';
import { LedgerDisplayControls } from '@/components/ledger/LedgerDisplayControls';
import { sortLedgerRows, type LedgerSortOrder } from '@/lib/ledger-display';
import { useAppRole } from '@/hooks/use-app-role';
import { hasPermission } from '@/lib/permissions';
import { cn } from '@/lib/utils';

const TRAY = 'MAIN' as const;

type PageTab = 'overview' | 'transfers' | 'history';
type HistoryFilter = 'transfers' | 'main';

function formatLogWhen(timestamp: string) {
  return new Date(timestamp).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function logSummary(log: CashDrawerLogEntry) {
  if (isTransferLogType(log.type)) {
    return log.type === 'TRANSFER_IN' ? 'Transfer in' : 'Transfer out';
  }
  switch (log.type) {
    case 'MANUAL_ADD':
      return 'Cash added';
    case 'CASH_DROP':
      return 'Withdrawal';
    case 'SHIFT_RESET':
      return 'Reset';
    case 'FLOAT_UPDATE':
      return 'Balance updated';
    case 'CASH_SALE':
      return 'Cash received';
    default:
      return log.type;
  }
}

function logAmountPrefix(log: CashDrawerLogEntry) {
  if (log.type === 'CASH_DROP' || log.type === 'TRANSFER_OUT') return '-';
  if (log.type === 'TRANSFER_IN' || log.type === 'MANUAL_ADD' || log.type === 'CASH_SALE') return '+';
  return '';
}

export function MainCashClientPage() {
  const { role } = useAppRole();
  const canTransferTrays = role ? hasPermission(role, 'canTransferCashTrays') : false;

  const [pageTab, setPageTab] = useState<PageTab>('overview');
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('transfers');
  const [drawerData, setDrawerData] = useState<CashDrawerData>(getCashDrawerData(TRAY));
  const [mainLogs, setMainLogs] = useState<CashDrawerLogEntry[]>([]);
  const [transferLogs, setTransferLogs] = useState<CashDrawerLogEntry[]>([]);
  const [trayBalances, setTrayBalances] = useState<Record<TrayType, number>>({
    RETAIL: getDrawerTotal(getCashDrawerData('RETAIL')),
    WHOLESALE: getDrawerTotal(getCashDrawerData('WHOLESALE')),
    MAIN: getDrawerTotal(getCashDrawerData('MAIN')),
  });
  const [showModal, setShowModal] = useState(false);
  const [historySortOrder, setHistorySortOrder] = useState<LedgerSortOrder>('newest');
  const [mainSummary, setMainSummary] = useState(() => getMainCashSummary());

  const cashBalance = getDrawerTotal(drawerData);
  const chequeBalance = mainSummary?.chequesInRegister ?? 0;

  const refresh = () => {
    setDrawerData(getCashDrawerData(TRAY));
    setMainSummary(getMainCashSummary());
    setMainLogs(getMainCashOnlyLogs());
    setTransferLogs(getTransferLogs());
    setTrayBalances({
      RETAIL: getDrawerTotal(getCashDrawerData('RETAIL')),
      WHOLESALE: getDrawerTotal(getCashDrawerData('WHOLESALE')),
      MAIN: getDrawerTotal(getCashDrawerData('MAIN')),
    });
  };

  useEffect(() => {
    void refreshCashDrawerCache().then(refresh).catch(console.error);
    return subscribeCashDrawer((update) => {
      if (update.tray === TRAY) {
        setDrawerData(update.data);
      }
      refresh();
    });
  }, []);

  const historyLogs = useMemo(
    () => (historyFilter === 'transfers' ? transferLogs : mainLogs),
    [historyFilter, mainLogs, transferLogs]
  );

  const displayedHistoryLogs = useMemo(
    () =>
      sortLedgerRows(historyLogs, historySortOrder, {
        date: (log) => log.timestamp,
        amount: (log) => log.amount,
      }),
    [historyLogs, historySortOrder]
  );

  const {
    paginatedItems: paginatedHistoryLogs,
    currentPage,
    totalPages,
    pageSize,
    totalItems,
    startIndex,
    endIndex,
    setCurrentPage,
    setPageSize,
    goToNextPage,
    goToPrevPage,
    goToFirstPage,
    goToLastPage,
    hasNextPage,
    hasPrevPage,
  } = usePagination(displayedHistoryLogs, { initialPageSize: 20 });

  const tabs: { id: PageTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Overview', icon: Landmark },
    ...(canTransferTrays
      ? [{ id: 'transfers' as const, label: 'Move cash', icon: ArrowLeftRight }]
      : []),
    { id: 'history', label: 'History', icon: History },
  ];

  return (
    <div className="space-y-4 max-w-3xl">
      <PageHeader
        title="Main Cash"
        subtitle="Admin office cash — balance, moves between trays, and recent activity"
      />

      <div className="flex gap-1 border-b border-border">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setPageTab(id)}
            className={cn(
              'flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 -mb-px transition-colors',
              pageTab === id
                ? 'border-accent text-accent'
                : 'border-transparent text-text-secondary hover:text-text-primary'
            )}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {pageTab === 'overview' && (
        <div className="space-y-4">
          <Card className="p-5">
            <p className="text-xs text-text-secondary mb-1">Main Cash (physical cash)</p>
            <p className="text-3xl font-bold tabular-nums text-text-primary">
              {formatCurrency(cashBalance)}
            </p>
            <p className="text-2xs text-text-tertiary mt-1">
              Add, withdraw, reset, and transfers only affect this cash balance.
            </p>

            <div className="mt-4 flex items-center gap-3 p-3 rounded-sm border border-dashed border-border bg-canvas/60">
              <FileCheck className="w-5 h-5 text-text-tertiary shrink-0" />
              <div className="min-w-0 text-xs">
                <p className="text-text-secondary">
                  Cheques in hand (not yet deposited):{' '}
                  <span className="font-semibold tabular-nums text-text-primary">
                    {formatCurrency(chequeBalance)}
                  </span>
                  {' · '}
                  Record and deposit in{' '}
                  <Link href="/purchasing/cheques" className="font-medium text-text-primary underline underline-offset-2 decoration-chrome-400 hover:decoration-ink">
                    Cheque register
                  </Link>
                  . Add/drop/reset here affects cash only.
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => setShowModal(true)}>
                <Wallet className="w-4 h-4" /> Add or withdraw
              </Button>
              {canTransferTrays && (
                <Button size="sm" variant="secondary" onClick={() => setPageTab('transfers')}>
                  <ArrowLeftRight className="w-4 h-4" /> Move to retail / wholesale
                </Button>
              )}
            </div>

            <details className="mt-4 text-xs">
              <summary className="cursor-pointer text-text-secondary hover:text-text-primary">
                Balance breakdown
              </summary>
              <div className="mt-2 grid grid-cols-2 gap-2 pt-2 border-t border-border">
                <div>
                  <span className="text-text-tertiary">Opening</span>
                  <p className="font-medium tabular-nums">{formatCurrency(drawerData.openingFloat)}</p>
                </div>
                <div>
                  <span className="text-text-tertiary">Manual adds</span>
                  <p className="font-medium tabular-nums text-accent">
                    +{formatCurrency(drawerData.manualAdds || 0)}
                  </p>
                </div>
                <div>
                  <span className="text-text-tertiary">Received</span>
                  <p className="font-medium tabular-nums text-success">
                    +{formatCurrency(drawerData.cashSales)}
                  </p>
                </div>
                <div>
                  <span className="text-text-tertiary">Withdrawals</span>
                  <p className="font-medium tabular-nums text-danger">
                    -{formatCurrency(drawerData.cashDrops)}
                  </p>
                </div>
              </div>
            </details>
          </Card>

          <Card className="p-4">
            <p className="text-xs font-medium text-text-primary mb-3">All tray balances</p>
            <div className="space-y-2">
              {CASH_TRAY_OPTIONS.map((tray) => (
                <div
                  key={tray}
                  className="flex items-center justify-between text-xs py-1.5 border-b border-border last:border-0"
                >
                  <span className="text-text-secondary">{getTrayFullLabel(tray)}</span>
                  <span className="font-semibold tabular-nums">{formatCurrency(trayBalances[tray])}</span>
                </div>
              ))}
            </div>
            <Link
              href="/pos/cash-drawer"
              className="mt-3 inline-flex items-center gap-1 text-xs font-medium font-medium text-text-primary underline underline-offset-2 decoration-chrome-400 hover:decoration-ink"
            >
              Open full cash drawer logs
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </Card>
        </div>
      )}

      {pageTab === 'transfers' && canTransferTrays && (
        <Card className="p-5">
          <p className="text-sm font-medium text-text-primary mb-1">Move cash between trays</p>
          <p className="text-xs text-text-secondary mb-4">
            Retail, wholesale, and main cash only. Each move is logged under History.
          </p>
          <CashTrayTransferForm embedded />
        </Card>
      )}

      {pageTab === 'history' && (
        <Card className="overflow-hidden">
          <div className="p-4 border-b border-border flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setHistoryFilter('transfers')}
              className={cn(
                'h-9 px-3 rounded-md text-xs font-medium border',
                historyFilter === 'transfers'
                  ? 'bg-ink border-ink text-white'
                  : 'border-border text-text-secondary'
              )}
            >
              Transfers ({transferLogs.length})
            </button>
            <button
              type="button"
              onClick={() => setHistoryFilter('main')}
              className={cn(
                'h-9 px-3 rounded-md text-xs font-medium border',
                historyFilter === 'main'
                  ? 'bg-ink border-ink text-white'
                  : 'border-border text-text-secondary'
              )}
            >
              Main Cash only ({mainLogs.length})
            </button>
            </div>
            <LedgerDisplayControls
              sortOrder={historySortOrder}
              onSortOrderChange={setHistorySortOrder}
            />
          </div>

          <ul className="divide-y divide-border">
            {displayedHistoryLogs.length === 0 ? (
              <li className="p-8 text-center text-xs text-text-tertiary">No entries yet.</li>
            ) : (
              paginatedHistoryLogs.map((log) => (
                <li key={log.id} className="px-4 py-3 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-text-primary">
                      {logSummary(log)}
                      {historyFilter === 'transfers' && (
                        <span className="text-text-tertiary font-normal">
                          {' '}
                          · {getTrayFullLabel(log.terminal as TrayType)}
                        </span>
                      )}
                    </p>
                    <p className="text-text-tertiary mt-0.5">{formatLogWhen(log.timestamp)}</p>
                    {log.note && (
                      <p className="text-text-secondary mt-1 truncate">{log.note}</p>
                    )}
                  </div>
                  <span
                    className={cn(
                      'font-semibold tabular-nums shrink-0',
                      logAmountPrefix(log) === '-' ? 'text-danger' : logAmountPrefix(log) === '+' ? 'text-success' : 'text-text-primary'
                    )}
                  >
                    {logAmountPrefix(log)}
                    {formatCurrency(log.amount)}
                  </span>
                </li>
              ))
            )}
          </ul>

          {displayedHistoryLogs.length > 0 && (
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              pageSize={pageSize}
              totalItems={totalItems}
              startIndex={startIndex}
              endIndex={endIndex}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
              onNextPage={goToNextPage}
              onPrevPage={goToPrevPage}
              onFirstPage={goToFirstPage}
              onLastPage={goToLastPage}
              hasNextPage={hasNextPage}
              hasPrevPage={hasPrevPage}
              itemLabel="entries"
            />
          )}
        </Card>
      )}

      {showModal && <CashDrawerModal tray={TRAY} onClose={() => setShowModal(false)} />}
    </div>
  );
}
