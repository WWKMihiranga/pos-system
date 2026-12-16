'use client';

/**
 * Motion budget helpers (PLAN.md §5). Heavy animation (GSAP timelines, Lottie)
 * must check `shouldUseRichMotion()` and fall back to a static state.
 */

type NavigatorWithHints = Navigator & {
  deviceMemory?: number;
  connection?: { saveData?: boolean; effectiveType?: string };
};

/** True on devices that should get the "lite" experience: low RAM, few cores, Save-Data or 2G. */
export function isLiteDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as NavigatorWithHints;
  if (nav.connection?.saveData) return true;
  if (nav.connection?.effectiveType && /(^|-)2g$/.test(nav.connection.effectiveType)) return true;
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 2) return true;
  if (typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 2) return true;
  return false;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Gate for any non-essential animation beyond simple CSS transitions. */
export function shouldUseRichMotion(): boolean {
  return !prefersReducedMotion() && !isLiteDevice();
}

/** Shared timings so CSS and JS animations feel like one system. */
export const MOTION = {
  fast: 0.15,
  base: 0.22,
  slow: 0.4,
  ease: 'power3.out',
} as const;
