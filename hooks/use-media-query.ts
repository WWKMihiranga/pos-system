'use client';

import { useSyncExternalStore } from 'react';

/**
 * Subscribes to a CSS media query. Returns `serverFallback` during SSR and the
 * first client render, so markup stays hydration-safe.
 */
export function useMediaQuery(query: string, serverFallback = false): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => serverFallback
  );
}

/** Tablet and up (≥ 768px) — matches Tailwind's `md` breakpoint. */
export function useIsDesktopDialog() {
  return useMediaQuery('(min-width: 768px)', true);
}

export function usePrefersReducedMotion() {
  return useMediaQuery('(prefers-reduced-motion: reduce)', false);
}
