'use client';

import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Select } from '@/components/ui/Input';

export interface PaginationProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  startIndex?: number;
  endIndex?: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  onNextPage?: () => void;
  onPrevPage?: () => void;
  onFirstPage?: () => void;
  onLastPage?: () => void;
  hasNextPage?: boolean;
  hasPrevPage?: boolean;
  pageSizeOptions?: number[];
  itemLabel?: string;
  className?: string;
  showPageSizeSelector?: boolean;
}

export function Pagination({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  startIndex: propStartIndex,
  endIndex: propEndIndex,
  onPageChange,
  onPageSizeChange,
  onNextPage,
  onPrevPage,
  onFirstPage,
  onLastPage,
  hasNextPage,
  hasPrevPage,
  pageSizeOptions = [10, 20, 50, 100],
  itemLabel = 'items',
  className,
  showPageSizeSelector = true,
}: PaginationProps) {
  if (totalItems === 0) {
    return null;
  }

  const startIndex = propStartIndex ?? ((currentPage - 1) * pageSize + 1);
  const endIndex = propEndIndex ?? Math.min(totalItems, currentPage * pageSize);

  // Generate page numbers to show
  const getPageNumbers = () => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }

    const pages: (number | string)[] = [];
    if (currentPage <= 4) {
      pages.push(1, 2, 3, 4, 5, '...', totalPages);
    } else if (currentPage >= totalPages - 3) {
      pages.push(
        1,
        '...',
        totalPages - 4,
        totalPages - 3,
        totalPages - 2,
        totalPages - 1,
        totalPages
      );
    } else {
      pages.push(
        1,
        '...',
        currentPage - 1,
        currentPage,
        currentPage + 1,
        '...',
        totalPages
      );
    }
    return pages;
  };

  const pages = getPageNumbers();

  return (
    <div
      className={cn(
        'flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-border bg-surface text-xs text-text-secondary select-none',
        className
      )}
    >
      {/* Left: Summary and Page Size */}
      <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-start">
        <span>
          Showing{' '}
          <span className="font-semibold text-text-primary tabular-nums">
            {startIndex}
          </span>
          –
          <span className="font-semibold text-text-primary tabular-nums">
            {endIndex}
          </span>{' '}
          of{' '}
          <span className="font-semibold text-text-primary tabular-nums">
            {totalItems}
          </span>{' '}
          {itemLabel}
        </span>

        {showPageSizeSelector && onPageSizeChange && (
          <div className="flex items-center gap-1.5 ml-1">
            <span className="text-text-tertiary hidden md:inline">Per page:</span>
            <Select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              density="compact"
              className="w-20 font-medium"
              aria-label="Items per page"
            >
              {(pageSizeOptions.includes(pageSize)
                ? pageSizeOptions
                : [...pageSizeOptions, pageSize].sort((a, b) => a - b)
              ).map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>

      {/* Right: Navigation Controls */}
      <div className="flex items-center gap-1 w-full sm:w-auto justify-center sm:justify-end">
        {/* First Page */}
        <button
          type="button"
          onClick={() => (onFirstPage ? onFirstPage() : onPageChange(1))}
          disabled={hasPrevPage !== undefined ? !hasPrevPage : currentPage <= 1}
          title="First page"
          className="p-1.5 rounded-sm border border-border bg-surface text-text-secondary hover:text-text-primary hover:bg-surface-hover disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronsLeft className="w-3.5 h-3.5" />
        </button>

        {/* Previous Page */}
        <button
          type="button"
          onClick={() => (onPrevPage ? onPrevPage() : onPageChange(currentPage - 1))}
          disabled={hasPrevPage !== undefined ? !hasPrevPage : currentPage <= 1}
          title="Previous page"
          className="p-1.5 rounded-sm border border-border bg-surface text-text-secondary hover:text-text-primary hover:bg-surface-hover disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        {/* Page numbers (visible on md+) */}
        <div className="hidden sm:flex items-center gap-1">
          {pages.map((p, idx) => {
            if (p === '...') {
              return (
                <span
                  key={`ellipsis-${idx}`}
                  className="px-2 py-1 text-text-tertiary text-xs"
                >
                  …
                </span>
              );
            }

            const pageNum = p as number;
            const isActive = pageNum === currentPage;

            return (
              <button
                key={pageNum}
                type="button"
                onClick={() => onPageChange(pageNum)}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'min-w-7 h-7 px-2 rounded-sm text-xs font-medium tabular-nums transition-colors flex items-center justify-center border',
                  isActive
                    ? 'bg-accent text-white border-accent shadow-xs'
                    : 'bg-surface text-text-secondary border-border hover:bg-surface-hover hover:text-text-primary'
                )}
              >
                {pageNum}
              </button>
            );
          })}
        </div>

        {/* Mobile page indicator */}
        <span className="sm:hidden px-2 text-xs text-text-secondary tabular-nums">
          Page {currentPage} of {totalPages}
        </span>

        {/* Next Page */}
        <button
          type="button"
          onClick={() => (onNextPage ? onNextPage() : onPageChange(currentPage + 1))}
          disabled={hasNextPage !== undefined ? !hasNextPage : currentPage >= totalPages}
          title="Next page"
          className="p-1.5 rounded-sm border border-border bg-surface text-text-secondary hover:text-text-primary hover:bg-surface-hover disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>

        {/* Last Page */}
        <button
          type="button"
          onClick={() => (onLastPage ? onLastPage() : onPageChange(totalPages))}
          disabled={hasNextPage !== undefined ? !hasNextPage : currentPage >= totalPages}
          title="Last page"
          className="p-1.5 rounded-sm border border-border bg-surface text-text-secondary hover:text-text-primary hover:bg-surface-hover disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronsRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
