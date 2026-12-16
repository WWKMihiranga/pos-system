import type { MetadataRoute } from 'next';

/** "Add to Home Screen" for tills and phones. Static assets only — no offline data (PLAN.md §15.2). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Paradent POS',
    short_name: 'Paradent',
    description: 'Paradent Enterprises point of sale, stock and purchasing.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#16171a',
    theme_color: '#16171a',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
