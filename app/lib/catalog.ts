// Shared catalog primitives — ONE definition each.
// (Previously: the promo card was constructed in 5 places with 3 different
// identities, B2 exclusion existed in 3 sites with 2 variants, and the daily
// rotation had 2 different implementations — aligned only by undocumented
// coincidence. Every consumer now imports from here.)
import type { Product } from "../types/product";

// Legacy identity that means "promo" in scraped data (searchCode on the
// original Szwego item that the promo card overwrote in place)
export const LEGACY_PROMO_ID = "_dubqfZxLSiD8-BmUmOI1zx5MzZv762JAPgNgi8A";
const LEGACY_PROMO_TITLE = "Please save my information";

// Hosts whose presence in a product image URL marks it as B2-hosted.
// These products are excluded from the default feed and only appear in
// their own category (commit 8562cae intent).
export const B2_HOSTS = ["backblazeb2.com", "workers.dev"] as const;

// The pinned promo card. timestamp = max so timestamp sorts always keep it on
// top (deterministic — better than the old Date.now()+1000000 for caching).
export const PROMO_CARD: Product = {
  id: "promo-card-hero",
  goodsId: "promo-card-hero",
  title: "HYPEAFNAN",
  coverImage: "SimpleHeroSection",
  images: ["/images/Firstproductbg.jpeg"],
  isPromo: true,
  timestamp: Number.MAX_SAFE_INTEGER,
};

// Does this product carry promo identity? Covers every historical detection:
// the explicit flag, the hero card, and the two legacy scraped identities.
export function isPromoProduct(p: Product): boolean {
  return (
    Boolean(p.isPromo) ||
    p.id === PROMO_CARD.id ||
    p.searchCode === "183822" ||
    p.id === LEGACY_PROMO_ID ||
    (p.title || "").includes(LEGACY_PROMO_TITLE)
  );
}

// Reshape any legacy promo identity into the canonical promo card
// (getProducts.applyCdn previously did this inline).
export function asPromoCard(p: Product): Product {
  return {
    ...p,
    title: PROMO_CARD.title,
    coverImage: "/images/Firstproductbg.jpeg",
    images: ["/images/Firstproductbg.jpeg"],
    isPromo: true,
  };
}

export function isB2Product(p: Product): boolean {
  const c = p.coverImage || p.imageUrl || "";
  return B2_HOSTS.some((h) => c.includes(h));
}

export function toTimestamp(p: Product): number {
  return Number(p.timestamp ?? p.createdAt ?? 0) || 0;
}

// Daily rotation — rotates the WHOLE list so homepage slice and API page
// math stay the same primitive (the two old implementations coincided only
// by coincidence). Homepage: rotateForDay(rest, LIMIT) then take LIMIT-1.
// API pages: slice consecutive windows of the same rotated array.
export function rotateForDay<T>(items: T[], limit: number): T[] {
  const dayNumber = Math.floor(Date.now() / (1000 * 60 * 60 * 24));
  const len = Math.max(items.length, 1);
  const startIdx = (dayNumber * (limit - 1)) % len;
  return [...items.slice(startIdx), ...items.slice(0, startIdx)];
}
