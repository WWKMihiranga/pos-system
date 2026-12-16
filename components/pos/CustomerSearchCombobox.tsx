'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Building2, Search, X, Check, ChevronDown, Loader2, Phone } from 'lucide-react';
import { formatCurrency } from '@/lib/pricing-engine';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils';

export interface WholesaleCustomerItem {
  id: string;
  name: string;
  businessName?: string | null;
  contactPerson?: string | null;
  phone?: string | null;
  address?: string | null;
  taxId?: string | null;
  creditLimit: number;
  currentBalance: number;
  wholesaleDiscountPercent?: number;
}

export interface CustomerSearchComboboxProps {
  customers: WholesaleCustomerItem[];
  selectedCustomerId: string;
  onSelectCustomer: (customer: WholesaleCustomerItem) => void;
  className?: string;
}

export function CustomerSearchCombobox({
  customers,
  selectedCustomerId,
  onSelectCustomer,
  className,
}: CustomerSearchComboboxProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [isSearchingServer, setIsSearchingServer] = useState(false);
  const [serverResults, setServerResults] = useState<WholesaleCustomerItem[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedCustomer =
    customers.find((c) => c.id === selectedCustomerId) ||
    serverResults.find((c) => c.id === selectedCustomerId) ||
    customers[0];

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Server-side search when typing query
  useEffect(() => {
    if (!isOpen || !query.trim()) {
      setServerResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearchingServer(true);
      try {
        const res = await fetch(`/api/customers?search=${encodeURIComponent(query.trim())}`);
        if (res.ok) {
          const data = await res.json();
          if (data.success && Array.isArray(data.customers)) {
            setServerResults(data.customers);
          }
        }
      } catch (err) {
        console.error('Failed to search customers via API:', err);
      } finally {
        setIsSearchingServer(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [query, isOpen]);

  // Combine and deduplicate local customers and server results
  const allCandidates = React.useMemo(() => {
    const map = new Map<string, WholesaleCustomerItem>();
    for (const c of customers) {
      map.set(c.id, c);
    }
    for (const c of serverResults) {
      if (!map.has(c.id)) {
        map.set(c.id, c);
      }
    }
    return Array.from(map.values());
  }, [customers, serverResults]);

  // Filter candidates based on query
  const filteredCustomers = React.useMemo(() => {
    if (!query.trim()) return allCandidates;
    const q = query.toLowerCase();
    return allCandidates.filter((c) => {
      const name = (c.name || '').toLowerCase();
      const bName = (c.businessName || '').toLowerCase();
      const contact = (c.contactPerson || '').toLowerCase();
      const phone = (c.phone || '').toLowerCase();
      const tax = (c.taxId || '').toLowerCase();
      return (
        name.includes(q) ||
        bName.includes(q) ||
        contact.includes(q) ||
        phone.includes(q) ||
        tax.includes(q)
      );
    });
  }, [allCandidates, query]);

  const handleSelect = (customer: WholesaleCustomerItem) => {
    onSelectCustomer(customer);
    setIsOpen(false);
    setQuery('');
  };

  const handleOpen = () => {
    setIsOpen(true);
    setQuery('');
    setTimeout(() => {
      inputRef.current?.focus();
    }, 50);
  };

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      {/* Trigger Button when closed */}
      {!isOpen ? (
        <button
          type="button"
          onClick={handleOpen}
          className="w-full flex items-center justify-between gap-2 bg-surface border border-border hover:border-accent/70 px-2.5 py-1.5 rounded-sm text-xs transition-colors text-left"
          title="Click to search and select wholesale dealer"
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Building2 className="w-3.5 h-3.5 text-accent shrink-0" />
            <div className="min-w-0 flex-1">
              <span className="font-semibold text-text-primary truncate block">
                {selectedCustomer ? (selectedCustomer.businessName || selectedCustomer.name) : 'Select dealer...'}
              </span>
              {selectedCustomer?.contactPerson && (
                <span className="text-2xs text-text-secondary truncate block">
                  Attn: {selectedCustomer.contactPerson} {selectedCustomer.phone ? `· ${selectedCustomer.phone}` : ''}
                </span>
              )}
            </div>
            {selectedCustomer && (selectedCustomer.wholesaleDiscountPercent ?? 0) > 0 && (
              <Badge variant="warning" className="shrink-0 text-3xs py-0 px-1.5 font-medium">
                {selectedCustomer.wholesaleDiscountPercent}% off
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-1 text-text-tertiary shrink-0">
            <Search className="w-3.5 h-3.5" />
            <ChevronDown className="w-3.5 h-3.5" />
          </div>
        </button>
      ) : (
        /* Active Search Input */
        <div className="relative flex items-center">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-tertiary pointer-events-none" />
          <input aria-label="Search dealer"
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setIsOpen(false);
              } else if (e.key === 'Enter' && filteredCustomers[0]) {
                e.preventDefault();
                handleSelect(filteredCustomers[0]);
              }
            }}
            placeholder="Search dealer by business name, contact, phone..."
            className="w-full bg-surface border border-accent pl-8 pr-16 py-1.5 rounded-sm text-xs text-text-primary placeholder:text-text-tertiary outline-none shadow-xs"
          />
          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
            {isSearchingServer && <Loader2 className="w-3 h-3 animate-spin text-accent" />}
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-text-tertiary hover:text-text-primary p-0.5 rounded-xs"
              title="Close search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Floating Dropdown */}
      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1 bg-surface border border-border shadow-lg rounded-sm z-50 overflow-hidden text-xs max-h-72 flex flex-col">
          <div className="p-2 border-b border-border bg-surface-hover/50 flex items-center justify-between text-2xs text-text-tertiary">
            <span>
              {filteredCustomers.length} dealer{filteredCustomers.length === 1 ? '' : 's'} found
            </span>
            <span>Press Enter to select top match</span>
          </div>

          <div className="overflow-y-auto divide-y divide-border/60">
            {filteredCustomers.length === 0 ? (
              <div className="p-4 text-center text-text-secondary text-xs">
                No wholesale dealers match &quot;{query}&quot;
              </div>
            ) : (
              filteredCustomers.map((c) => {
                const isSelected = c.id === selectedCustomerId;
                const displayName = c.businessName || c.name;
                const balanceOwed = Math.max(0, c.currentBalance ?? 0);

                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelect(c)}
                    className={cn(
                      'w-full text-left p-2.5 transition-colors flex items-center justify-between gap-3 hover:bg-surface-hover',
                      isSelected && 'bg-accent-soft/40 border-l-2 border-accent'
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-text-primary block truncate">{displayName}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-accent shrink-0" />}
                      </div>
                      <div className="flex items-center gap-2 text-2xs text-text-secondary mt-0.5">
                        {c.contactPerson && <span>Attn: {c.contactPerson}</span>}
                        {c.phone && (
                          <span className="flex items-center gap-0.5">
                            <Phone className="w-2.5 h-2.5 text-text-tertiary" />
                            {c.phone}
                          </span>
                        )}
                        {!c.contactPerson && !c.phone && <span>Wholesale dealer</span>}
                      </div>
                    </div>

                    <div className="text-right shrink-0 flex flex-col items-end gap-0.5">
                      {(c.wholesaleDiscountPercent ?? 0) > 0 && (
                        <Badge variant="warning" className="text-3xs py-0 px-1 font-medium">
                          {c.wholesaleDiscountPercent}% discount
                        </Badge>
                      )}
                      {balanceOwed > 0 && (
                        <span className="text-3xs text-danger font-medium tabular-nums">
                          Bal: {formatCurrency(balanceOwed)}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
