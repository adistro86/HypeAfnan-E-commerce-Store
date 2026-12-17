/**
 * Rebuilds products_index.json from products.json — the SINGLE source of truth.
 *
 * Contract (must match app/lib/getProducts.ts + app/api/products/route.ts):
 *   id, goodsId, title, searchCode, coverImage, tagId, tagName, groupName,
 *   _source, timestamp (fixes the "New" tab sort — was a silent no-op),
 *   category (fixes category-text fuzzy search for JSON products),
 *   hasVideo (precomputed — the API's video tab previously JSON.stringify'd
 *   all 62,968 products per request).
 *
 * IMPORTANT: sources ONLY from products.json. Never products_local.json —
 * that file is dev-only (local WebP paths) and previously produced a
 * drifting index artifact when run on a dev machine.
 * Output is compact (no pretty-print) — the old 2-space-indent artifact
 * was 30MB; compact cuts cold-start parse cost substantially.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MAIN_FILE  = path.join(__dirname, "../app/data/products.json");
const TAGS_FILE  = path.join(__dirname, "../app/data/product_tags.json");
const INDEX_FILE = path.join(__dirname, "../app/data/products_index.json");

console.log("=== Rebuilding products_index.json (from products.json) ===");
const { products } = JSON.parse(fs.readFileSync(MAIN_FILE, "utf-8"));

let tagsMap = {};
if (fs.existsSync(TAGS_FILE)) {
  tagsMap = JSON.parse(fs.readFileSync(TAGS_FILE, "utf-8"));
  console.log(`Tags loaded for ${Object.keys(tagsMap).length} products`);
}

const hasVideo = (p) =>
  Boolean(
    (Array.isArray(p.images) && p.images.some((i) => {
      const s = String(i).toLowerCase();
      return s.includes(".mp4") || s.includes("pvod");
    })) ||
    p.videoUrl ||
    p.video ||
    p.hasVideo
  );

const index = products.map((p) => {
  const gid = p.goodsId || p.id || "";
  const tag = tagsMap[gid] || {};
  return {
    id:          p.id,
    goodsId:     p.goodsId,
    title:       p.title,
    searchCode:  p.searchCode,
    coverImage:  p.coverImage,
    createdAt:   p.createdAt || null,
    tagId:       tag.tagId   || p.tagId   || null,
    tagName:     tag.tagName || p.tagName || null,
    groupName:   tag.groupName || p.groupName || null,
    _source:     p._source   || null,
    timestamp:   p.timestamp || p.createdAt || null,
    category:    p.category  || null,
    hasVideo:    hasVideo(p),
  };
});

fs.writeFileSync(INDEX_FILE, JSON.stringify({ products: index }));
console.log(`Done! Written ${index.length} products to products_index.json`);
