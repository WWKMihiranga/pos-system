import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { AuthProvider } from "@/components/providers/AuthProvider";
import { UiProviders } from "@/components/providers/UiProviders";
import "./globals.css";

// Fonts are committed in app/fonts (OFL-1.1, from Fontsource; licences alongside).
// Local files mean no Google request at build or runtime, and immutable caching.
const plexSans = localFont({
  variable: "--font-plex-sans",
  display: "swap",
  src: [
    { path: "./fonts/ibm-plex-sans-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/ibm-plex-sans-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/ibm-plex-sans-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "./fonts/ibm-plex-sans-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
});

const plexMono = localFont({
  variable: "--font-plex-mono",
  display: "swap",
  preload: false,
  src: [
    { path: "./fonts/ibm-plex-mono-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/ibm-plex-mono-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/ibm-plex-mono-latin-600-normal.woff2", weight: "600", style: "normal" },
  ],
});

const saira = localFont({
  variable: "--font-saira",
  display: "swap",
  src: [
    { path: "./fonts/saira-semi-condensed-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/saira-semi-condensed-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "./fonts/saira-semi-condensed-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
});

export const metadata: Metadata = {
  title: "Paradent POS | Inventory & Sales System",
  description: "Modern production-ready POS and inventory management system for Paradent POS.",
  applicationName: "Paradent POS",
  appleWebApp: { capable: true, title: "Paradent", statusBarStyle: "black-translucent" },
  icons: {
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#16171a",
};

const LITE_FLAG_SCRIPT = `try{var n=navigator,c=n.connection||{};if(c.saveData||/(^|-)2g$/.test(c.effectiveType||"")||(n.deviceMemory&&n.deviceMemory<=2)||(n.hardwareConcurrency&&n.hardwareConcurrency<=2))document.documentElement.setAttribute("data-lite","")}catch(e){}`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${plexSans.variable} ${plexMono.variable} ${saira.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* Marks low-end / Save-Data devices before first paint so CSS can drop
            non-essential motion (same rule as lib/motion.ts isLiteDevice). */}
        <script dangerouslySetInnerHTML={{ __html: LITE_FLAG_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <AuthProvider>
          <UiProviders>{children}</UiProviders>
        </AuthProvider>
      </body>
    </html>
  );
}
