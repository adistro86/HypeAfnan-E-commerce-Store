import path from "path";
import fs from "fs";
import productDates from "../data/product_dates.json";
import type { Product } from "../types/product";
import { asPromoCard, LEGACY_PROMO_ID } from "./catalog";

const createdAtByProduct = productDates as Record<string, string>;

export type { Product };
// The JSON files genuinely carry arbitrary extra fields — the index signature
// lives HERE (at the parse boundary) instead of on the canonical Product type,
// so unknown fields surface as compile errors everywhere else.
type RawProduct = Product & { [key: string]: unknown };

// Separate cache for listing (lean index) vs detail (full data)
let cachedIndex: RawProduct[] | null = null;
let cachedFull: RawProduct[] | null = null;
let cachedIndexMtime = 0;
let cachedFullMtime = 0;
// id -> product lookup map, rebuilt whenever cachedFull is (audit: the old
// linear .find() scanned 62,968 items on every product-detail request)
let cachedFullById: Map<string, RawProduct> | null = null;

function buildIdMap(products: RawProduct[]): Map<string, RawProduct> {
  const map = new Map<string, RawProduct>();
  for (const p of products) {
    // First match wins — preserves the old .find() semantics for duplicates
    for (const key of [p.goodsId, p.id, p.searchCode]) {
      if (key && !map.has(key)) map.set(key, p);
    }
  }
  return map;
}

// Helper to route Backblaze URLs through the Cloudflare Worker CDN
// and reshape legacy promo identities into the canonical promo card.
function applyCdn(p: RawProduct): RawProduct {
  if (p.searchCode === '183822' || p.id === LEGACY_PROMO_ID) {
    return { ...asPromoCard(p) } as RawProduct;
  }

  const workerUrl = "https://hypeafnan-cdn.afnanimran61.workers.dev";

  // Dispatch videos/covers move off Vercel egress (754 MB in public/) onto Cloudflare R2
  // (free storage, zero egress) once VIDEO_CDN_BASE is set. Unset = local public/ paths
  // (dev + until the R2 migration completes), so this flag gates the cutover.
  const videoCdnBase = process.env.VIDEO_CDN_BASE || "";

  const rewrite = (url: string) => {
    if (!url) return url;
    let u = url
      .replace("https://f005.backblazeb2.com/file/HypeAfnan-images", workerUrl)
      .replace("https://HypeAfnan-images.s3.us-east-005.backblazeb2.com", workerUrl);
    if (videoCdnBase) {
      // /Dispatched/... or /Dispatched Part N/... -> <VIDEO_CDN_BASE>/Dispatched.../...
      u = u.replace(/^\/(Dispatched[^/]*)\//, `${videoCdnBase}/$1/`);
    }
    return u;
  };

  return {
    ...p,
    coverImage: p.coverImage ? rewrite(p.coverImage) : p.coverImage,
    imageUrl: p.imageUrl ? rewrite(p.imageUrl) : p.imageUrl,
    images: p.images ? p.images.map(rewrite) : p.images,
  };
}

function applyImportDate<T extends Product>(p: T): T {
  const createdAt = p.createdAt || createdAtByProduct[p.goodsId || p.id || ""];
  return createdAt ? { ...p, createdAt } : p;
}

/**
 * Returns lean products for listing (id, title, coverImage, category only).
 * Uses products_index.json (4.5MB) — much faster cold starts than products.json (24.7MB).
 * Cache is mtime-aware: automatically reloads if the JSON file changes on disk.
 */
export function getAllProducts(): RawProduct[] {
  const cwd = process.cwd();

  // Always prefer the lean index for listing — works on Vercel and locally
  const indexFile = path.join(cwd, "app/data/products_index.json");
  const fallbackFile = path.join(cwd, "app/data/products.json");
  const file = fs.existsSync(indexFile) ? indexFile : fallbackFile;

  // Invalidate cache if the file has been modified since last read
  let mtime = 0;
  try { mtime = fs.statSync(file).mtimeMs; } catch { /* ignore */ }
  if (cachedIndex && mtime === cachedIndexMtime) return cachedIndex;

  try {
    const raw = fs.readFileSync(file, "utf-8");
    const data = JSON.parse(raw);
    const rawProducts = (data.products || []) as RawProduct[];
    cachedIndex = rawProducts.map((p) => applyImportDate(applyCdn(p)));
    cachedIndexMtime = mtime;
  } catch (e) {
    // Fallback to full products.json if index is unreadable.
    // NOTE: this read is guarded too — an unguarded throw here 500s the
    // homepage (there is no route-level try/catch above us).
    console.error("products_index.json unreadable, falling back to products.json:", e);
    try {
      const raw = fs.readFileSync(fallbackFile, "utf-8");
      const data = JSON.parse(raw);
      const rawProducts = (data.products || []) as RawProduct[];
      cachedIndex = rawProducts.map((p) => applyImportDate(applyCdn(p)));
      // Key 0 (not the index's mtime): the full-file data must NOT be served
      // under the index's cache key — otherwise a recovered index would look
      // "unchanged" and the fallback data would persist. With key 0, every
      // call retries the index until it reads successfully again.
      cachedIndexMtime = 0;
    } catch (fallbackError) {
      // Both sources unreadable: fail with an empty catalog rather than crashing
      // the request — the error boundaries show a recoverable state, not a 500.
      console.error("Both product data files unreadable:", fallbackError);
      cachedIndex = [];
      cachedIndexMtime = 0;
    }
  }
  return cachedIndex!;
}

/**
 * Returns a single product with full data for the product detail page.
 * Uses products.json (full data) for detail — only called per-product, not in bulk.
 * On Vercel: uses products.json (CDN image URLs).
 * Locally: uses products_local.json (local WebP paths) if available.
 */
export function getProductById(id: string): Product | undefined {
  const cwd = process.cwd();
  const localFile = path.join(cwd, "app/data/products_local.json");
  const mainFile = path.join(cwd, "app/data/products.json");
  const isVercel = !!process.env.VERCEL;
  const file = !isVercel && fs.existsSync(localFile) ? localFile : mainFile;

  // Invalidate cache if the file has been modified since last read
  let mtime = 0;
  try { mtime = fs.statSync(file).mtimeMs; } catch { /* ignore */ }
  if (!cachedFull || mtime !== cachedFullMtime) {
    let raw: string;
    try {
      raw = fs.readFileSync(file, "utf-8");
      const data = JSON.parse(raw);
      const rawProducts = (data.products || []) as RawProduct[];
      cachedFull = rawProducts.map((p) => applyImportDate(applyCdn(p)));
      cachedFullById = buildIdMap(cachedFull);
      cachedFullMtime = mtime;
    } catch {
      // products_local.json may be mid-write (download script running) — fall back to stable products.json
      raw = fs.readFileSync(mainFile, "utf-8");
      const data = JSON.parse(raw);
      const rawProducts = (data.products || []) as RawProduct[];
      cachedFull = rawProducts.map((p) => applyImportDate(applyCdn(p)));
      cachedFullById = buildIdMap(cachedFull);
      cachedFullMtime = mtime;
    }
  }

  if (id === 'promo-card-hero') {
    return {
      id: "promo-card-hero",
      goodsId: "promo-card-hero",
      title: "HYPEAFNAN",
      coverImage: "/images/Firstproductbg.jpeg",
      images: ["/images/Firstproductbg.jpeg"],
      isPromo: true
    };
  }

  return cachedFullById?.get(id);
}
