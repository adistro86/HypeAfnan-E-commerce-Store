import createNextIntlPlugin from "next-intl/plugin";
import type { NextConfig } from "next";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const nextConfig: NextConfig = {
  poweredByHeader: false, // hide X-Powered-By: Next.js
  images: {
    unoptimized: true,
    // Tightened from the previous hostname "**" wildcard (any host allowed)
    // to the actual image sources the catalog uses.
    remotePatterns: [
      { protocol: "https", hostname: "xcimg.szwego.com" },           // Szwego product covers (~98% of grid)
      { protocol: "https", hostname: "cdn.sanity.io" },             // Sanity assets
      { protocol: "https", hostname: "hypeafnan-cdn.afnanimran61.workers.dev" }, // Cloudflare Worker CDN (B2 images + videos)
      { protocol: "https", hostname: "cdn.hypeafnan.com" },         // custom CDN domain
      { protocol: "https", hostname: "f005.backblazeb2.com" },      // pre-Worker B2 URLs still present in data
      { protocol: "https", hostname: "*.supabase.co" },             // Supabase avatar storage
      { protocol: "https", hostname: "lh3.googleusercontent.com" }, // Google OAuth avatars
    ],
  },
  async headers() {
    return [
      // Baseline security headers (audit: none existed beyond Vercel's HSTS)
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      {
        // 7-day browser caching for site images (owner-requested): a returning
        // visitor within a week loads previously-viewed images straight from
        // their browser cache — zero Vercel egress, zero repeat downloads.
        // Was: Vercel default `public, max-age=0, must-revalidate` (re-check
        // every visit). stale-while-revalidate gives a 1-day grace window
        // so updated files roll out smoothly.
        source: "/images/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" },
        ],
      },
      {
        // Payment-proof screenshots (product gallery assets) — same policy
        source: "/Payments/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
