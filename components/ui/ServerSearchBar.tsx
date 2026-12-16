'use client';

import React, { useEffect, useState } from 'react';
import { Search, X, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';

export interface ServerSearchBarProps {
  value?: string;
  onSearch: (query: string) => void;
  placeholder?: string;
  isLoading?: boolean;
  className?: string;
  itemCount?: number;
  itemLabel?: string;
  autoFocus?: boolean;
  buttonText?: string;
  children?: React.ReactNode;
}

export function ServerSearchBar({
  value: controlledValue,
  onSearch,
  placeholder = 'Search...',
  isLoading = false,
  className,
  itemCount,
  itemLabel = 'records',
  autoFocus = false,
  buttonText = 'Search',
  children,
}: ServerSearchBarProps) {
  const [query, setQuery] = useState(controlledValue ?? '');

  // Sync internal state when controlled value changes externally
  useEffect(() => {
    if (controlledValue !== undefined && controlledValue !== query) {
      setQuery(controlledValue);
    }
  }, [controlledValue]);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    onSearch(query.trim());
  };

  const handleClear = () => {
    setQuery('');
    onSearch('');
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={cn('flex flex-col sm:flex-row items-stretch sm:items-center gap-2', className)}
    >
      <div className="relative flex-1">
        {/* Leading search icon */}
        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary pointer-events-none flex items-center justify-center">
          <Search className="w-4 h-4" />
        </div>

        {/* Search input field */}
        <input aria-label={placeholder}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          autoFocus={autoFocus}
          className="w-full bg-surface border border-border pl-9 pr-8 h-8 rounded-sm text-xs text-text-primary placeholder:text-text-tertiary outline-none transition-colors focus:border-accent"
        />

        {/* Clear button when query is present */}
        {query && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-tertiary hover:text-text-primary p-0.5 rounded-sm transition-colors"
            title="Clear search"
            aria-label="Clear search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {children}

      {/* Explicit Search Button */}
      <Button
        type="submit"
        variant="primary"
        size="sm"
        disabled={isLoading}
        className="shrink-0 font-medium px-4"
      >
        {isLoading ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Searching...</span>
          </>
        ) : (
          <>
            <Search className="w-3.5 h-3.5" />
            <span>{buttonText}</span>
          </>
        )}
      </Button>

      {/* Optional count display */}
      {typeof itemCount === 'number' && (
        <span className="text-xs text-text-secondary whitespace-nowrap shrink-0 self-end sm:self-center ml-1">
          {itemCount} {itemLabel} found
        </span>
      )}
    </form>
  );
}
