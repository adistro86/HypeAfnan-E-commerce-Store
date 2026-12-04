import createNextIntlPlugin from "next-intl/plugin";
import type { NextConfig } from "next";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
    ],
  },
  async headers() {
    return [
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
