/*24-11-2027 | Aditya | Added a 10-minute edge cache (s-maxage=600, stale-while-revalidate=3600) so Vercel serves repeat shoppers from its free CDN 
instead of waking up a serverless function and re-querying Sanity on every single page load or scroll.
*/

import { NextRequest, NextResponse } from "next/server";
// NOTE: no `revalidate` segment export here. This handler reads request search
// params, so the segment config is inert per Next 16 docs (it only applies to
// request-less handlers) — and on Vercel it appears to trigger the platform's
// own cache management, which rewrote our manual Cache-Control to plain
// "public" in production (verified: local Next serves the full header,
// production served "public" only). The manual headers below are the source
// of truth for this route's caching.
import { getAllProducts } from "../../lib/getProducts";
import type { Product } from "../../types/product";
import { PROMO_CARD, isB2Product, toTimestamp, rotateForDay } from "../../lib/catalog";
import { filterByDateRange, parseDateRange } from "../../lib/dateFilter";

// Shape returned by the Sanity GROQ query (getSanityProducts)
type SanityRawProduct = {
  _id: string;
  searchCode?: string;
  category?: string;
  subCategory?: string;
  images?: string[];
  _createdAt?: string;
};
import productTagsData from "../../data/product_tags.json";
import tagMapData from "../../data/tag_map.json";
import { getSanityProducts } from "../../../sanity/client";

import categoriesData from "../../data/categories.json";

const productTagsMap = productTagsData as Record<string, number[]>;
const tagMap = tagMapData as Record<string, { groupName: string; tagName: string }>;
const categoriesList = categoriesData as Array<{ groupName: string; tags: Array<{ tagId: number }> }>;

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const limit = Math.min(300, Math.max(1, parseInt(searchParams.get("limit") || "30", 10)));
  const search = (searchParams.get("search") || "").trim().toLowerCase();

  const category = (searchParams.get("category") || "all").toLowerCase();
  const tagId = searchParams.get("tagId") || "";
  const tagName = (searchParams.get("tagName") || "").trim().toLowerCase();
  const groupName = (searchParams.get("groupName") || "").trim().toLowerCase();
  const dateRange = parseDateRange(searchParams.get("startDate"), searchParams.get("endDate"));
  const parsedOffset = parseInt(searchParams.get("tzOffset") || "0", 10);
  const tzOffset = Number.isFinite(parsedOffset)
    ? Math.min(840, Math.max(-720, parsedOffset))
    : 0;

  let sanityProducts: Product[] = [];
  try {
    const raw: SanityRawProduct[] | null = await getSanityProducts();
    sanityProducts = (raw || []).map((p) => ({
      id: `sanity_${p._id}`,
      goodsId: `sanity_${p._id}`,
      searchCode: p.searchCode,
      category: p.category,
      subCategory: p.subCategory,
      createdAt: p._createdAt,
      coverImage: p.images?.[0] ?? undefined,
      images: p.images || [],
      timestamp: Date.now(), // Always sort Sanity products to the top
      _fromSanity: true,
    }));
    console.log("SANITY FETCH SUCCESS:", sanityProducts.length);
  } catch (error) {
    console.error("SANITY FETCH ERROR:", error);
    // Sanity unavailable — continue with JSON products only
  }

  const jsonProducts = getAllProducts();
  
  // Merge: Promo Card first (single shared definition), then Sanity products, then JSON products
  const products: Product[] = [PROMO_CARD, ...sanityProducts, ...jsonProducts];

  let filtered = products;

  // Apply daily rotation to the default catalog so pagination stays in sync with homepage
  if (category === "all" && !tagId && !tagName && !groupName && !search) {
    const promoCard = products[0];
    // Exclude Backblaze-hosted products from the public feed — they only appear in their own category
    const restProducts = products.slice(1).filter((p: Product) => !isB2Product(p));
    // Rotate the whole list: page math and the homepage slice now share ONE primitive
    filtered = [promoCard, ...rotateForDay(restProducts, limit)];
  }

  // Filter by Tab/Category
  if (category === "new") {
    // Sanity products are always newest — pin them first, then sort JSON products by timestamp
    // Exclude Backblaze products from the New feed
    const sanity = products.filter((p: Product) => p._fromSanity);
    const rest = products.filter((p: Product) => {
      if (p._fromSanity) return false;
      return !isB2Product(p);
    }).sort((a, b) => toTimestamp(b) - toTimestamp(a));
    filtered = [...sanity, ...rest];
  } else if (category === "video") {
    filtered = products.filter((p) => {
      if (p.hasVideo) return true;
      const str = JSON.stringify(p).toLowerCase();
      return str.includes(".mp4") || str.includes("pvod") || !!p.videoUrl || !!p.video;
    });
  } else if (category === "photos") {
    filtered = products.filter((p) => {
      const cover = p.coverImage || p.imageUrl || (p.images && p.images[0]);
      return !!cover;
    });
  }

  // Exact Category / Tag Filtering using product_tags.json (scraped directly from Topokay)
  if (tagId) {
    const targetTagId = Number(tagId);

    filtered = filtered.filter((p: Product) => {
      // Sanity product: match by subCategory string against tagName from URL
      if (p._fromSanity) {
        return tagName && (p.subCategory || "").toLowerCase() === tagName.toLowerCase();
      }
      // JSON product: match by tag ID
      const pId = p.goodsId || p.id || "";
      const tags = productTagsMap[pId];
      return tags && tags.includes(targetTagId);
    });

    filtered.sort((a, b) => toTimestamp(b) - toTimestamp(a));
  } else if (groupName && groupName !== "all") {
    const fromTagMap = Object.keys(tagMap)
      .filter((tid) => tagMap[tid].groupName.toLowerCase() === groupName)
      .map((tid) => Number(tid));
    const matchingGroup = categoriesList.find(
      (g) => (g.groupName || "").toLowerCase() === groupName
    );
    const fromCategories = matchingGroup && matchingGroup.tags
      ? matchingGroup.tags.map((t) => Number(t.tagId))
      : [];
    const groupTagIds = Array.from(new Set([...fromTagMap, ...fromCategories]));

    filtered = filtered.filter((p: Product) => {
      // Sanity product: match by category string
      if (p._fromSanity) {
        return (p.category || "").toLowerCase() === groupName;
      }
      // JSON product: match by tag ID
      const pId = p.goodsId || p.id || "";
      const tags = productTagsMap[pId];
      return tags && tags.some((t) => groupTagIds.includes(t));
    });
  } else if (tagName) {
    filtered = filtered.filter((p: Product) => {
      if (p._fromSanity) {
        return (p.subCategory || "").toLowerCase().includes(tagName);
      }
      const pId = p.goodsId || p.id || "";
      const tags = productTagsMap[pId];
      return tags && tags.some((t) => (tagMap[String(t)]?.tagName || "").toLowerCase().includes(tagName));
    });
  }

  if (search) {
    // Find ALL products whose searchCode or goodsId exactly matches the query
    const exactCodeMatches = products.filter(
      (p) =>
        (p.searchCode || "").toLowerCase() === search ||
        (p.goodsId || p.id || "").toLowerCase() === search
    );

    if (exactCodeMatches.length > 0) {
      const matches = filterByDateRange(exactCodeMatches, dateRange, tzOffset);
      // Return all exact matches — client redirects only if there's exactly 1
      return NextResponse.json(
        // Uniform response contract: both branches carry hasMore AND totalPages
        { products: matches, total: matches.length, page: 1, limit, totalPages: 1, hasMore: false, exactMatch: true },
        { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } }
      );
    }

    // Fuzzy match: title, searchCode, category
    filtered = filtered.filter(
      (p) =>
        (p.title || p.name || "").toLowerCase().includes(search) ||
        (p.searchCode || p.goodsCode || "").toLowerCase().includes(search) ||
        (p.category || "").toLowerCase().includes(search)
    );
  }

  filtered = filterByDateRange(filtered, dateRange, tzOffset);

  const total = filtered.length;
  const totalPages = Math.ceil(total / limit);
  const start = (page - 1) * limit;
  const paginated = filtered.slice(start, start + limit);
  const hasMore = start + limit < filtered.length;

  return NextResponse.json(
    { products: paginated, total: filtered.length, totalPages, hasMore, exactMatch: false },
    {
      status: 200,
      headers: {
        // Edge (s-maxage=600) + browser (max-age=300) + stale-while-revalidate:
        // repeat shoppers get the feed from their own browser cache within 5 min,
        // the edge serves everyone else without waking a serverless function.
        "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=3600",
      },
    }
  );
}
