'use client';

import React from 'react';
import { Select } from '@/components/ui/Input';
import { LEDGER_SORT_OPTIONS, type LedgerSortOrder } from '@/lib/ledger-display';
import { cn } from '@/lib/utils';

export type LedgerTypeFilterOption = { value: string; label: string };

interface LedgerDisplayControlsProps {
  sortOrder: LedgerSortOrder;
  onSortOrderChange: (order: LedgerSortOrder) => void;
  typeFilter?: string;
  onTypeFilterChange?: (type: string) => void;
  typeOptions?: LedgerTypeFilterOption[];
  className?: string;
}

export function LedgerDisplayControls({
  sortOrder,
  onSortOrderChange,
  typeFilter,
  onTypeFilterChange,
  typeOptions,
  className,
}: LedgerDisplayControlsProps) {
  return (
    <div className={cn('flex flex-wrap items-center gap-3', className)}>
      <label className="flex items-center gap-2 text-xs text-text-secondary">
        <span className="font-medium whitespace-nowrap">Order</span>
        <Select aria-label="Order"
          value={sortOrder}
          onChange={(e) => onSortOrderChange(e.target.value as LedgerSortOrder)}
          className="py-1.5 text-xs min-w-[160px] font-medium"
        >
          {LEDGER_SORT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </Select>
      </label>

      {typeOptions && typeFilter !== undefined && onTypeFilterChange && (
        <label className="flex items-center gap-2 text-xs text-text-secondary">
          <span className="font-medium whitespace-nowrap">Type</span>
          <Select aria-label="Type"
            value={typeFilter}
            onChange={(e) => onTypeFilterChange(e.target.value)}
            className="py-1.5 text-xs min-w-[140px] font-medium"
          >
            {typeOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </label>
      )}
    </div>
  );
}
