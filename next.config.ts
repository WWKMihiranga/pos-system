import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // AVIF first (about half the bytes of WebP for the login art), WebP fallback.
    formats: ["image/avif", "image/webp"],
    // Next 16 only accepts listed qualities; 50 is used by the login hero.
    qualities: [50, 75],
  },
};

export default nextConfig;
