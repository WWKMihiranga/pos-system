'use client';

import React, { useMemo, useState, useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useAppRole } from '@/hooks/use-app-role';
import {
  Wallet,
  ArrowDownRight,
  ArrowUpRight,
  PlusCircle,
  RotateCcw,
  RefreshCw,
  Search,
  Filter,
  History,
  Store,
  Building2,
  Landmark,
  Loader2,
} from 'lucide-react';
import { formatCurrency } from '@/lib/pricing-engine';
import { cn } from '@/lib/utils';
import { Select } from '@/components/ui/Input';
import {
  CashDrawerData,
  CashDrawerLogEntry,
  TrayType,
  getCashDrawerData,
  getCashDrawerLogs,
  getDrawerTotal,
  refreshCashDrawerCache,
  subscribeCashDrawer,
} from '@/lib/cash-drawer';
import { Badge } from '@/components/ui/Badge';
import { Pagination } from '@/components/ui/Pagination';
import { usePagination } from '@/hooks/use-pagination';
import { CashDrawerModal } from '@/components/pos/CashDrawerModal';
import { UserRole } from '@/types';
import { hasPermission } from '@/lib/permissions';
import { getTrayFullLabel } from '@/lib/cash-drawer-labels';
import { CashTrayTransferForm } from '@/components/cash/CashTrayTransferForm';
import { LedgerDisplayControls } from '@/components/ledger/LedgerDisplayControls';
import { sortLedgerRows, type LedgerSortOrder } from '@/lib/ledger-display';

type ViewScope = 'RETAIL' | 'WHOLESALE' | 'ALL';

function resolveViewScope(
  role: UserRole,
  pathname: string,
  trayParam: string | null
): ViewScope {
  if (role === 'CASHIER' || pathname.startsWith('/pos/retail') || trayParam === 'RETAIL') {
    return 'RETAIL';
  }
  if (role === 'WHOLESALE_STAFF' || pathname.startsWith('/pos/wholesale') || trayParam === 'WHOLESALE') {
    return 'WHOLESALE';
  }
  return 'ALL';
}

function TrayCard({
  tray,
  data,
  isLoading,
  onManage,
}: {
  tray: TrayType;
  data: CashDrawerData;
  isLoading?: boolean;
  onManage: () => void;
}) {
  const isRetail = tray === 'RETAIL';
  const isMain = tray === 'MAIN';
  const total = getDrawerTotal(data);
  const Icon = isMain ? Landmark : isRetail ? Store : Building2;

  return (
    <div className="bg-surface p-5 rounded-lg border border-border shadow-sm space-y-4">
      <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex min-w-0 items-center gap-2">
          <div
            className={`p-2 rounded ${
              isMain
                ? 'border border-central-border bg-surface text-central'
                : isRetail
                ? 'border border-retail-border bg-surface text-retail'
                : 'border border-wholesale-border bg-surface text-wholesale'
            }`}
          >
            <Icon className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-text-primary">{getTrayFullLabel(tray)}</h2>
            <p className="text-3xs text-text-tertiary">
              {isMain ? 'Admin office cash' : isRetail ? 'Terminal: Retail POS' : 'Terminal: Wholesale POS'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onManage}
          aria-label={`Manage ${getTrayFullLabel(tray)}`}
          className="flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-md bg-ink px-4 text-sm font-semibold text-white transition-colors hover:bg-chrome-800 pointer-coarse:h-11"
        >
          {/* "Manage" on every tray, so the button fits beside the title when three cards share a row. */}
          <Wallet className="w-4 h-4 text-chrome-300" /> Manage
        </button>
      </div>

      <div
        className={`p-3 rounded text-center border ${
          isMain
            ? 'border-central-border bg-central-soft/40'
            : isRetail
            ? 'border-retail-border bg-retail-soft/40'
            : 'border-wholesale-border bg-wholesale-soft/40'
        }`}
      >
        <span className="text-xs text-text-secondary block font-medium">
          {isMain ? 'Current balance' : `Actual cash in ${isRetail ? 'Retail' : 'Wholesale'} tray`}
        </span>
        {isLoading ? (
          <span className="inline-block h-8 w-44 rounded-sm animate-shimmer my-0.5" />
        ) : (
          <span
            className={`text-2xl font-bold tabular-nums ${
              isMain
                ? 'text-ink'
                : isRetail
                ? 'text-ink'
                : 'text-ink'
            }`}
          >
            {formatCurrency(total)}
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="bg-canvas p-2.5 rounded border border-border">
          <span className="text-3xs text-text-tertiary block">Opening Float</span>
          <span className="font-semibold text-text-primary">{formatCurrency(data.openingFloat)}</span>
        </div>
        <div className="bg-canvas p-2.5 rounded border border-border">
          <span className="text-3xs text-text-tertiary block">Cash Sales</span>
          <span className="font-semibold text-success">+{formatCurrency(data.cashSales)}</span>
        </div>
        <div className="bg-canvas p-2.5 rounded border border-border">
          <span className="text-3xs text-text-tertiary block">Manual Adds</span>
          <span className="font-semibold text-accent">+{formatCurrency(data.manualAdds || 0)}</span>
        </div>
        <div className="bg-canvas p-2.5 rounded border border-border">
          <span className="text-3xs text-text-tertiary block">Safe Drops</span>
          <span className="font-semibold text-danger">-{formatCurrency(data.cashDrops)}</span>
        </div>
      </div>
    </div>
  );
}

export default function CashDrawerLogsPage() {
  const pathname = usePathname() ?? '';
  const searchParams = useSearchParams();
  const { role, isLoading: roleLoading } = useAppRole();
  const trayParam = searchParams?.get('tray') ?? null;

  const viewScope = useMemo(
    () => (role ? resolveViewScope(role, pathname, trayParam) : null),
    [role, pathname, trayParam]
  );

  const [retailData, setRetailData] = useState<CashDrawerData>(getCashDrawerData('RETAIL'));
  const [wholesaleData, setWholesaleData] = useState<CashDrawerData>(getCashDrawerData('WHOLESALE'));
  const [mainData, setMainData] = useState<CashDrawerData>(getCashDrawerData('MAIN'));
  const [logs, setLogs] = useState<CashDrawerLogEntry[]>([]);
  const [activeModalTray, setActiveModalTray] = useState<TrayType | null>(null);
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [terminalFilter, setTerminalFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [logSortOrder, setLogSortOrder] = useState<LedgerSortOrder>('newest');
  const [isLoadingLogs, setIsLoadingLogs] = useState<boolean>(true);

  const showRetail = viewScope === 'ALL' || viewScope === 'RETAIL';
  const showWholesale =
    role !== null &&
    (viewScope === 'ALL' || viewScope === 'WHOLESALE') &&
    hasPermission(role, 'canAccessWholesalePos');
  const showMainCash =
    role !== null &&
    viewScope === 'ALL' &&
    hasPermission(role, 'canManageCreditLimits');
  const canTransferTrays =
    role !== null && hasPermission(role, 'canTransferCashTrays');

  useEffect(() => {
    if (!viewScope) return;
    setTerminalFilter(viewScope === 'ALL' ? 'ALL' : viewScope);
  }, [viewScope]);

  useEffect(() => {
    if (!viewScope) return;

    const syncFromCache = () => {
      setRetailData(getCashDrawerData('RETAIL'));
      setWholesaleData(getCashDrawerData('WHOLESALE'));
      setMainData(getCashDrawerData('MAIN'));
      if (viewScope === 'RETAIL') setLogs(getCashDrawerLogs('RETAIL'));
      else if (viewScope === 'WHOLESALE') setLogs(getCashDrawerLogs('WHOLESALE'));
      else setLogs(getCashDrawerLogs());
    };

    setIsLoadingLogs(true);
    void refreshCashDrawerCache()
      .then(syncFromCache)
      .catch(console.error)
      .finally(() => {
        setIsLoadingLogs(false);
      });

    const unsubscribe = subscribeCashDrawer((update) => {
      if (update.tray === 'RETAIL') setRetailData(update.data);
      if (update.tray === 'WHOLESALE') setWholesaleData(update.data);
      if (update.tray === 'MAIN') setMainData(update.data);
      if (update.logsUpdated || update.data) {
        if (viewScope === 'RETAIL') setLogs(getCashDrawerLogs('RETAIL'));
        else if (viewScope === 'WHOLESALE') setLogs(getCashDrawerLogs('WHOLESALE'));
        else setLogs(getCashDrawerLogs());
      }
    });

    return () => unsubscribe();
  }, [viewScope]);

  const filteredLogs = logs.filter((log) => {
    const matchesType = typeFilter === 'ALL' || log.type === typeFilter;
    const matchesTerminal =
      viewScope !== 'ALL'
        ? log.terminal === viewScope
        : terminalFilter === 'ALL' || log.terminal === terminalFilter;
    const matchesSearch =
      !searchQuery ||
      log.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (log.note && log.note.toLowerCase().includes(searchQuery.toLowerCase())) ||
      log.amount.toString().includes(searchQuery);
    return matchesType && matchesTerminal && matchesSearch;
  });

  const sortedFilteredLogs = useMemo(
    () =>
      sortLedgerRows(filteredLogs, logSortOrder, {
        date: (log) => log.timestamp,
        amount: (log) => log.amount,
      }),
    [filteredLogs, logSortOrder]
  );

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    totalItems,
    totalPages,
    paginatedItems: paginatedLogs,
  } = usePagination(sortedFilteredLogs, { initialPageSize: 20 });

  const getLogTypeBadge = (type: CashDrawerLogEntry['type']) => {
    switch (type) {
      case 'CASH_SALE':
        return (
          <Badge variant="success" className="flex items-center gap-1 font-semibold">
            <ArrowDownRight className="w-3 h-3" /> Cash Sale
          </Badge>
        );
      case 'MANUAL_ADD':
        return (
          <Badge variant="neutral" className="flex items-center gap-1 font-semibold border-retail-border">
            <PlusCircle className="w-3 h-3" /> Cash Added
          </Badge>
        );
      case 'CASH_DROP':
        return (
          <Badge variant="danger" className="flex items-center gap-1 font-semibold">
            <ArrowUpRight className="w-3 h-3" /> Safe Cash Drop
          </Badge>
        );
      case 'SHIFT_RESET':
        return (
          <Badge variant="warning" className="flex items-center gap-1 font-semibold">
            <RotateCcw className="w-3 h-3" /> Shift Reset
          </Badge>
        );
      case 'FLOAT_UPDATE':
        return (
          <Badge variant="neutral" className="flex items-center gap-1 font-semibold">
            <RefreshCw className="w-3 h-3" /> Float Updated
          </Badge>
        );
      case 'TRANSFER_IN':
        return (
          <Badge variant="success" className="flex items-center gap-1 font-semibold">
            <ArrowDownRight className="w-3 h-3" /> Transfer In
          </Badge>
        );
      case 'TRANSFER_OUT':
        return (
          <Badge variant="danger" className="flex items-center gap-1 font-semibold">
            <ArrowUpRight className="w-3 h-3" /> Transfer Out
          </Badge>
        );
      default:
        return <Badge variant="neutral">{type}</Badge>;
    }
  };

  const pageTitle =
    viewScope === 'RETAIL'
      ? 'Retail Cash Tray'
      : viewScope === 'WHOLESALE'
      ? 'Wholesale Cash Tray'
      : 'Retail & Wholesale Cash Trays';

  if (roleLoading || !role || !viewScope) {
    return (
      <div className="p-12 flex flex-col items-center justify-center gap-3 text-text-secondary">
        <Loader2 className="w-6 h-6 animate-spin text-accent" />
        <span className="text-sm">Loading cash drawer…</span>
      </div>
    );
  }

  const pageSubtitle =
    viewScope === 'RETAIL'
      ? 'Cash drawer balance and audit logs for the retail POS terminal.'
      : viewScope === 'WHOLESALE'
      ? 'Cash drawer balance and audit logs for the wholesale POS terminal.'
      : 'Independent cash drawer monitoring and audit logs for retail and wholesale POS terminals.';

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-md bg-accent-soft text-accent">
              <History className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold text-text-primary tracking-tight">{pageTitle}</h1>
          </div>
          <p className="text-xs text-text-secondary mt-1">{pageSubtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setIsLoadingLogs(true);
            refreshCashDrawerCache()
              .then(() => {
                setRetailData(getCashDrawerData('RETAIL'));
                setWholesaleData(getCashDrawerData('WHOLESALE'));
                setMainData(getCashDrawerData('MAIN'));
                if (viewScope === 'RETAIL') setLogs(getCashDrawerLogs('RETAIL'));
                else if (viewScope === 'WHOLESALE') setLogs(getCashDrawerLogs('WHOLESALE'));
                else setLogs(getCashDrawerLogs());
              })
              .catch(console.error)
              .finally(() => setIsLoadingLogs(false));
          }}
          disabled={isLoadingLogs}
          className="self-start md:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-sm border border-border bg-surface hover:bg-surface-hover text-text-secondary hover:text-text-primary transition-colors disabled:opacity-50"
        >
          <RefreshCw className={cn('w-3.5 h-3.5', isLoadingLogs && 'animate-spin text-accent')} />
          <span>{isLoadingLogs ? 'Refreshing…' : 'Refresh logs'}</span>
        </button>
      </div>

      <div
        className={`grid grid-cols-1 gap-6 ${
          [showRetail, showWholesale, showMainCash].filter(Boolean).length >= 2
            ? 'md:grid-cols-2 xl:grid-cols-3'
            : 'max-w-xl'
        }`}
      >
        {showRetail && (
          <TrayCard tray="RETAIL" data={retailData} isLoading={isLoadingLogs} onManage={() => setActiveModalTray('RETAIL')} />
        )}
        {showWholesale && (
          <TrayCard
            tray="WHOLESALE"
            data={wholesaleData}
            isLoading={isLoadingLogs}
            onManage={() => setActiveModalTray('WHOLESALE')}
          />
        )}
        {showMainCash && (
          <TrayCard tray="MAIN" data={mainData} isLoading={isLoadingLogs} onManage={() => setActiveModalTray('MAIN')} />
        )}
      </div>

      {canTransferTrays && viewScope === 'ALL' && <CashTrayTransferForm />}

      <div className="bg-surface p-4 rounded-md border border-border flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          {isLoadingLogs ? (
            <Loader2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-accent animate-spin pointer-events-none" />
          ) : (
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-tertiary pointer-events-none" />
          )}
          <input aria-label="Search cash log"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isLoadingLogs ? 'Loading logs…' : 'Search by log ID, note, or amount...'}
            disabled={isLoadingLogs}
            className="w-full bg-canvas border border-border pl-9 pr-3 py-2 rounded-sm text-xs text-text-primary outline-none focus:border-accent disabled:opacity-60"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto">
          <div className="flex items-center gap-1.5 text-xs text-text-tertiary shrink-0">
            <Filter className="w-3.5 h-3.5" /> Filter:
          </div>

          <Select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            density="compact"
            aria-label="Event type"
            className="w-auto min-w-44"
          >
            <option value="ALL">All Event Types</option>
            <option value="CASH_SALE">Cash Sales</option>
            <option value="MANUAL_ADD">Cash Additions</option>
            <option value="CASH_DROP">Safe Drops</option>
            <option value="SHIFT_RESET">Shift Resets</option>
            <option value="TRANSFER_IN">Transfers In</option>
            <option value="TRANSFER_OUT">Transfers Out</option>
          </Select>

          {viewScope === 'ALL' && (
            <Select
              value={terminalFilter}
              onChange={(e) => setTerminalFilter(e.target.value)}
              density="compact"
              aria-label="Cash tray"
              className="w-auto min-w-44 font-semibold"
            >
              <option value="ALL">All Cash Trays</option>
              <option value="RETAIL">Retail Cash Tray</option>
              {hasPermission(role, 'canAccessWholesalePos') && (
                <option value="WHOLESALE">Wholesale Cash Tray</option>
              )}
              {showMainCash && <option value="MAIN">Main Cash</option>}
            </Select>
          )}

          <LedgerDisplayControls sortOrder={logSortOrder} onSortOrderChange={setLogSortOrder} />
        </div>
      </div>

      <div className="bg-surface border border-border rounded-md overflow-hidden shadow-sm">
        <div className="p-3 bg-canvas border-b border-border flex items-center justify-between">
          <h3 className="text-xs font-bold text-text-primary uppercase tracking-wide">
            {viewScope === 'RETAIL'
              ? 'Retail Cash Logs'
              : viewScope === 'WHOLESALE'
              ? 'Wholesale Cash Logs'
              : 'Cash Tray Audit Logs'}
          </h3>
          <span className="text-2xs text-text-tertiary">
            {isLoadingLogs ? (
              <span className="inline-flex items-center gap-1.5 text-accent font-medium">
                <Loader2 className="w-3 h-3 animate-spin" />
                Loading logs…
              </span>
            ) : (
              `${sortedFilteredLogs.length} events logged`
            )}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="data-table w-full text-xs text-left border-collapse">
            <thead className="bg-surface-hover border-b border-border text-text-tertiary font-semibold uppercase tracking-wider text-3xs">
              <tr>
                <th className="p-3">Log / date</th>
                <th className="p-3">Event Type</th>
                {viewScope === 'ALL' && <th className="p-3">Cash Tray</th>}
                <th className="p-3 text-right">Amount</th>
                <th className="p-3 text-right">Tray Balance After</th>
                <th className="p-3">Notes &amp; Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoadingLogs ? (
                <tr>
                  <td
                    colSpan={viewScope === 'ALL' ? 6 : 5}
                    className="p-12 text-center text-text-secondary"
                  >
                    <div className="flex flex-col items-center justify-center gap-3">
                      <div className="p-3 rounded-full bg-accent-soft text-accent">
                        <Loader2 className="w-6 h-6 animate-spin" />
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-text-primary">
                          Loading cash logs…
                        </p>
                        <p className="text-xs text-text-tertiary">
                          Fetching drawer balance and audit records…
                        </p>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : sortedFilteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={viewScope === 'ALL' ? 6 : 5} className="p-8 text-center text-text-tertiary">
                    No cash drawer logs found matching search filters.
                  </td>
                </tr>
              ) : (
                paginatedLogs.map((log) => {
                  const isPositive =
                    log.type === 'CASH_SALE' ||
                    log.type === 'MANUAL_ADD' ||
                    log.type === 'SHIFT_RESET' ||
                    log.type === 'TRANSFER_IN';
                  return (
                    <tr key={log.id} className="hover:bg-surface-hover transition-colors">
                      <td data-label="Log / date" className="p-3">
                        <div className="font-mono font-semibold text-text-primary">{log.id}</div>
                        <div className="mt-0.5 whitespace-nowrap text-xs font-normal text-text-tertiary">
                          {new Date(log.timestamp).toLocaleString('en-US', {
                            month: 'short',
                            day: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </div>
                      </td>
                      <td data-label="Event Type" className="p-3 whitespace-nowrap">{getLogTypeBadge(log.type)}</td>
                      {viewScope === 'ALL' && (
                        <td data-label="Cash Tray" className="p-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-2xs text-3xs font-mono font-bold ${
                              log.terminal === 'MAIN'
                                ? 'bg-central-soft text-text-primary border border-central-border'
                                : log.terminal === 'RETAIL'
                                ? 'bg-retail-soft text-text-primary border border-retail-border'
                                : 'bg-wholesale-soft text-text-primary border border-wholesale-border'
                            }`}
                          >
                            {log.terminal === 'MAIN'
                              ? 'Main Cash'
                              : log.terminal === 'RETAIL'
                              ? 'Retail Tray'
                              : 'Wholesale Tray'}
                          </span>
                        </td>
                      )}
                      <td data-label="Amount"
                        className={`p-3 text-right font-semibold tabular-nums whitespace-nowrap ${
                          log.type === 'CASH_DROP'
                            ? 'text-danger'
                            : isPositive
                            ? 'text-success'
                            : 'text-text-primary'
                        }`}
                      >
                        {log.type === 'CASH_DROP' || log.type === 'TRANSFER_OUT' ? '-' : isPositive ? '+' : ''}
                        {formatCurrency(log.amount)}
                      </td>
                      <td data-label="Tray Balance After" className="p-3 text-right font-bold text-text-primary tabular-nums whitespace-nowrap">
                        {formatCurrency(log.balanceAfter)}
                      </td>
                      <td data-label="Notes & Details" className="p-3 text-text-secondary"><div className="md:line-clamp-2 md:min-w-44 md:max-w-64" title={log.note || undefined}>{log.note || '—'}</div></td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!isLoadingLogs && sortedFilteredLogs.length > 0 && (
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={totalItems}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            itemLabel="events"
          />
        )}
      </div>

      {activeModalTray && (
        <CashDrawerModal tray={activeModalTray} onClose={() => setActiveModalTray(null)} />
      )}
    </div>
  );
}
