import { cn } from '@/lib/utils';

/** Compact identity tile: ink plate, brand-red letter (icon ≠ background colour). */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-md bg-ink font-display text-lg font-bold leading-none text-brand-on-ink',
        className
      )}
    >
      P
    </span>
  );
}

export function BrandWordmark({ className }: { className?: string }) {
  return (
    <span className={cn('min-w-0 leading-tight', className)}>
      <span className="block truncate font-display text-base font-bold tracking-wide text-ink uppercase">
        Paradent
      </span>
      <span className="block truncate text-2xs text-text-tertiary">Enterprises · POS</span>
    </span>
  );
}
