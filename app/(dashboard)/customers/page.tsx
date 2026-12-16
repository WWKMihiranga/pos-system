'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Building2, Plus, ArrowRight, Phone, Mail, MapPin, FileText, Edit, Search, LayoutGrid, List } from 'lucide-react';
import { formatCurrency } from '@/lib/pricing-engine';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Pagination } from '@/components/ui/Pagination';
import { usePagination } from '@/hooks/use-pagination';
import { ServerSearchBar } from '@/components/ui/ServerSearchBar';
import { useAppRole } from '@/hooks/use-app-role';
import { hasPermission } from '@/lib/permissions';
import {
  DealerAccountModal,
  type WholesaleDealerRecord,
} from '@/components/customers/DealerAccountModal';

export default function CustomersPage() {
  const { role, isLoading: roleLoading } = useAppRole();
  const showCreditSummary = role ? hasPermission(role, 'canManageCreditLimits') : false;
  const canManageDealers = role ? hasPermission(role, 'canManageCustomers') : false;

  const [customers, setCustomers] = useState<any[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [dealerModalMode, setDealerModalMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [editingDealer, setEditingDealer] = useState<WholesaleDealerRecord | null>(null);

  useEffect(() => {
    setIsSearching(true);
    const url = searchQuery.trim()
      ? `/api/customers?search=${encodeURIComponent(searchQuery.trim())}`
      : '/api/customers';

    fetch(url)
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setCustomers(
            data.customers.map((c: any) => ({
              ...c,
              type: c.customerType,
            }))
          );
        }
      })
      .finally(() => {
        setLoadingCustomers(false);
        setIsSearching(false);
      });
  }, [searchQuery]);

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    totalItems,
    totalPages,
    paginatedItems: paginatedCustomers,
  } = usePagination(customers, { initialPageSize: 10 });

  if (roleLoading || !role || loadingCustomers) {
    return (
      <div className="p-6 text-sm text-text-secondary">Loading customers...</div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Wholesale dealer accounts"
        subtitle={
          showCreditSummary
            ? 'Business dealer directory, credits, debits & statement ledger'
            : 'Business dealer directory & contact details'
        }
        actions={
          canManageDealers && (
            <Button size="sm" onClick={() => setDealerModalMode('create')}>
              <Plus className="w-4 h-4" /> Add dealer
            </Button>
          )
        }
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex-1 max-w-md">
          <ServerSearchBar
            value={searchQuery}
            onSearch={setSearchQuery}
            isLoading={isSearching}
            placeholder="Search dealers by business name, contact, phone, email..."
            itemCount={customers.length}
            itemLabel="dealers"
          />
        </div>

        <div className="flex items-center gap-1 bg-surface-hover p-1 rounded-sm border border-border shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={cn(
              'p-1.5 rounded-xs transition-colors',
              viewMode === 'grid'
                ? 'bg-surface text-text-primary shadow-xs font-medium'
                : 'text-text-tertiary hover:text-text-secondary'
            )}
            title="Grid view"
            aria-label="Grid view"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={cn(
              'p-1.5 rounded-xs transition-colors',
              viewMode === 'list'
                ? 'bg-surface text-text-primary shadow-xs font-medium'
                : 'text-text-tertiary hover:text-text-secondary'
            )}
            title="List view"
            aria-label="List view"
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {dealerModalMode !== 'closed' && (
        <DealerAccountModal
          customer={dealerModalMode === 'edit' ? editingDealer : null}
          showCreditFields={showCreditSummary}
          onClose={() => {
            setDealerModalMode('closed');
            setEditingDealer(null);
          }}
          onCustomerCreated={(customer) => {
            setCustomers((prev) =>
              [{ ...customer, type: 'WHOLESALE', customerType: 'WHOLESALE' }, ...prev].sort(
                (a, b) =>
                  (a.businessName || a.name).localeCompare(b.businessName || b.name)
              )
            );
          }}
          onCustomerUpdated={(customer) => {
            setCustomers((prev) =>
              prev
                .map((c) =>
                  c.id === customer.id
                    ? { ...c, ...customer, type: 'WHOLESALE', customerType: 'WHOLESALE' }
                    : c
                )
                .sort((a, b) =>
                  (a.businessName || a.name).localeCompare(b.businessName || b.name)
                )
            );
          }}
        />
      )}

      {customers.length === 0 ? (
        <Card className="p-8 text-center text-sm text-text-secondary border-dashed">
          <Building2 className="w-8 h-8 text-text-tertiary mx-auto mb-2" />
          <p>
            {searchQuery.trim()
              ? `No dealer accounts found matching "${searchQuery}"`
              : 'No wholesale dealer accounts yet.'}
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {viewMode === 'grid' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {paginatedCustomers.map((c) => {
                const balanceOwed = Math.max(0, c.currentBalance ?? 0);

                return (
                  <Card key={c.id} className="p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Building2 className="w-4 h-4 text-accent shrink-0" />
                          <h3 className="font-semibold text-sm text-text-primary truncate">
                            {c.businessName || c.name}
                          </h3>
                        </div>
                        {c.contactPerson && (
                          <p className="text-xs text-text-secondary mt-0.5">
                            Attn: {c.contactPerson}
                          </p>
                        )}
                      </div>
                      <Badge variant="neutral" className="shrink-0">
                        WHOLESALE
                      </Badge>
                    </div>

                    {showCreditSummary && (
                      <div className="grid grid-cols-2 gap-2">
                        <div className="bg-canvas p-3 rounded-sm border border-border text-xs text-center">
                          <span className="text-text-tertiary block text-2xs mb-0.5">Wholesale discount</span>
                          <span className="font-semibold text-accent tabular-nums text-sm">
                            {(c.wholesaleDiscountPercent ?? 0).toFixed(1)}%
                          </span>
                        </div>
                        <div className="bg-canvas p-3 rounded-sm border border-border text-xs text-center">
                          <span className="text-text-tertiary block text-2xs mb-0.5">Balance owed</span>
                          <span className="font-semibold text-text-primary tabular-nums text-sm">
                            {formatCurrency(balanceOwed)}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="text-xs text-text-secondary space-y-1.5 pt-1">
                      {c.phone && (
                        <p className="flex items-center gap-2">
                          <Phone className="w-3.5 h-3.5 text-text-tertiary shrink-0" />
                          <span>{c.phone}</span>
                        </p>
                      )}
                      {c.email && (
                        <p className="flex items-center gap-2">
                          <Mail className="w-3.5 h-3.5 text-text-tertiary shrink-0" />
                          <span>{c.email}</span>
                        </p>
                      )}
                      {c.address && (
                        <p className="flex items-center gap-2">
                          <MapPin className="w-3.5 h-3.5 text-text-tertiary shrink-0" />
                          <span>{c.address}</span>
                        </p>
                      )}
                      {c.taxId && (
                        <p className="flex items-center gap-2">
                          <FileText className="w-3.5 h-3.5 text-text-tertiary shrink-0" />
                          <span>Tax ID: {c.taxId}</span>
                        </p>
                      )}
                    </div>

                    {c.notes && (
                      <p className="text-2xs text-text-tertiary italic">
                        Note: {c.notes}
                      </p>
                    )}

                    <div className="pt-2 border-t border-border flex justify-end gap-2">
                      {canManageDealers && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setEditingDealer(c as WholesaleDealerRecord);
                            setDealerModalMode('edit');
                          }}
                        >
                          <Edit className="w-3.5 h-3.5" /> Edit
                        </Button>
                      )}
                      <Link href={`/customers/${c.id}`}>
                        <Button variant="secondary" size="sm">
                          {showCreditSummary ? (
                            <>View ledger <ArrowRight className="w-3.5 h-3.5" /></>
                          ) : (
                            <>View account <ArrowRight className="w-3.5 h-3.5" /></>
                          )}
                        </Button>
                      </Link>
                    </div>
                  </Card>
                );
              })}
            </div>
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="data-table w-full text-left text-xs">
                  <thead className="bg-surface-hover border-b border-border text-text-tertiary font-medium uppercase tracking-wider text-3xs">
                    <tr>
                      <th className="p-3">Dealer / Business</th>
                      <th className="p-3">Contact</th>
                      <th className="p-3">Location</th>
                      {showCreditSummary && (
                        <>
                          <th className="p-3 text-right">Discount</th>
                          <th className="p-3 text-right">Balance Owed</th>
                        </>
                      )}
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {paginatedCustomers.map((c) => {
                      const balanceOwed = Math.max(0, c.currentBalance ?? 0);
                      return (
                        <tr key={c.id} className="hover:bg-surface-hover/50 transition-colors">
                          <td data-label="Dealer / Business" className="p-3">
                            <div className="flex items-center gap-2">
                              <Building2 className="w-4 h-4 text-accent shrink-0" />
                              <div>
                                <span className="font-semibold text-text-primary block">
                                  {c.businessName || c.name}
                                </span>
                                {c.contactPerson && (
                                  <span className="text-2xs text-text-secondary">
                                    Attn: {c.contactPerson}
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td data-label="Contact" className="p-3 text-text-secondary">
                            <div className="space-y-0.5">
                              {c.phone && (
                                <div className="flex items-center gap-1.5">
                                  <Phone className="w-3 h-3 text-text-tertiary shrink-0" />
                                  <span>{c.phone}</span>
                                </div>
                              )}
                              {c.email && (
                                <div className="flex items-center gap-1.5">
                                  <Mail className="w-3 h-3 text-text-tertiary shrink-0" />
                                  <span>{c.email}</span>
                                </div>
                              )}
                              {!c.phone && !c.email && <span className="text-text-tertiary">—</span>}
                            </div>
                          </td>
                          <td data-label="Location" className="p-3 text-text-secondary">
                            {c.address ? (
                              <div className="flex items-start gap-1.5 md:min-w-40 md:max-w-56" title={c.address}>
                                <MapPin className="mt-0.5 w-3 h-3 text-text-tertiary shrink-0" />
                                <span className="md:line-clamp-2">{c.address}</span>
                              </div>
                            ) : (
                              <span className="text-text-tertiary">—</span>
                            )}
                          </td>
                          {showCreditSummary && (
                            <>
                              <td data-label="Discount" className="p-3 text-right font-medium text-accent tabular-nums">
                                {(c.wholesaleDiscountPercent ?? 0).toFixed(1)}%
                              </td>
                              <td data-label="Balance Owed" className="p-3 text-right font-semibold text-text-primary tabular-nums">
                                {formatCurrency(balanceOwed)}
                              </td>
                            </>
                          )}
                          <td data-label="" data-cell="actions" className="p-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {canManageDealers && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    setEditingDealer(c as WholesaleDealerRecord);
                                    setDealerModalMode('edit');
                                  }}
                                  title="Edit dealer"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </Button>
                              )}
                              <Link href={`/customers/${c.id}`}>
                                <Button variant="secondary" size="sm">
                                  {showCreditSummary ? 'Ledger' : 'Account'} <ArrowRight className="w-3.5 h-3.5" />
                                </Button>
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <Card className="overflow-hidden">
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={totalItems}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
              itemLabel="dealers"
            />
          </Card>
        </div>
      )}
    </div>
  );
}
