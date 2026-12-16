/** Shared look for text inputs and dropdown triggers (plain module: safe in server and client code). */
export const fieldClasses = [
  'w-full rounded-sm border border-border-strong bg-surface px-3 py-2 text-sm text-text-primary',
  'min-h-10 outline-none transition-[border-color,box-shadow] duration-150',
  'hover:border-chrome-400',
  'focus:border-ink focus:ring-3 focus:ring-ink/10',
  'aria-invalid:border-danger aria-invalid:ring-danger/15',
  'disabled:cursor-not-allowed disabled:bg-canvas disabled:opacity-60',
  // Taller hit area on touch devices (text stays 16px there — see globals.css).
  'pointer-coarse:min-h-11',
].join(' ');
