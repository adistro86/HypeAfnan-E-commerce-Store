/*24-11-2027 | Aditya | Added a 10-minute edge cache (s-maxage=600, stale-while-revalidate=3600) so Vercel serves repeat shoppers from its free CDN 
instead of waking up a serverless function and re-querying Sanity on every single page load or scroll.
*/

import { NextRequest, NextResponse } from "next/server";
//export const revalidate = 0; // force fresh reads - Aditya 24/11/2027
export const revalidate = 600;
import { getAllProducts, type Product } from "../../lib/getProducts";

// Shape returned by the Sanity GROQ query (getSanityProducts)
type SanityRawProduct = {
  _id: string;
  searchCode?: string;
  category?: string;
  subCategory?: string;
  images?: string[];
};

// Unified feed shape: JSON Product + fields only Sanity/promo/derived items carry
type FeedProduct = Product & {
  _fromSanity?: boolean;
  subCategory?: string;
  timestamp?: number;
  createdAt?: string;
  hasVideo?: boolean;
  videoUrl?: string;
  video?: string;
};

const toTimestamp = (p: FeedProduct): number =>
  Number(p.timestamp ?? p.createdAt ?? 0) || 0;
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

  let sanityProducts: FeedProduct[] = [];
  try {
    const raw: SanityRawProduct[] | null = await getSanityProducts();
    sanityProducts = (raw || []).map((p) => ({
      id: `sanity_${p._id}`,
      goodsId: `sanity_${p._id}`,
      searchCode: p.searchCode,
      category: p.category,
      subCategory: p.subCategory,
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
  
  // Create a hardcoded promo card that will always be pinned to the front
  const hardcodedPromoCard: FeedProduct = {
    id: "promo-card-hero",
    goodsId: "promo-card-hero",
    title: "HYPEAFNAN",
    coverImage: "SimpleHeroSection",
    images: ["/images/Firstproductbg.jpeg"],
    isPromo: true,
    timestamp: Date.now() + 1000000, // Ensure it sorts to the top if sorting is applied
  };

  // Merge: Promo Card first, then Sanity products, then JSON products
  const products = [hardcodedPromoCard, ...sanityProducts, ...jsonProducts];

  let filtered = products;

  // Apply daily rotation to the default catalog so pagination stays in sync with homepage
  if (category === "all" && !tagId && !tagName && !groupName && !search) {
    const promoCard = products[0];
    // Exclude Backblaze-hosted products from the public feed — they only appear in their own category
    const restProducts = products.slice(1).filter((p: FeedProduct) => {
      const c = p.coverImage || p.imageUrl || "";
      return !c.includes("backblazeb2.com") && !c.includes("workers.dev");
    });
    const dayNumber = Math.floor(Date.now() / (1000 * 60 * 60 * 24));
    const startIdx = (dayNumber * 299) % restProducts.length;

    // Create the fully rotated array
    const slice1 = restProducts.slice(startIdx);
    const slice2 = restProducts.slice(0, startIdx);
    filtered = [promoCard, ...slice1, ...slice2];
  }

  // Filter by Tab/Category
  if (category === "new") {
    // Sanity products are always newest — pin them first, then sort JSON products by timestamp
    // Exclude Backblaze products from the New feed
    const sanity = products.filter((p: FeedProduct) => p._fromSanity);
    const rest = products.filter((p: FeedProduct) => {
      if (p._fromSanity) return false;
      const c = p.coverImage || p.imageUrl || "";
      return !c.includes("backblazeb2.com") && !c.includes("workers.dev");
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

    filtered = filtered.filter((p: FeedProduct) => {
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

    filtered = filtered.filter((p: FeedProduct) => {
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
    filtered = filtered.filter((p: FeedProduct) => {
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
      // Return all exact matches — client redirects only if there's exactly 1
      return NextResponse.json(
        // Uniform response contract: both branches carry hasMore AND totalPages
        // (the client previously read totalPages which only this branch returned,
        // silently breaking homepage infinite scroll at 600 items)
        { products: exactCodeMatches, total: exactCodeMatches.length, page: 1, limit, totalPages: 1, hasMore: false, exactMatch: true },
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
        //"Cache-Control": "public, max-age=0, must-revalidate" - Aditya 24/11/2027
		"Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600",
      },
    }
  );
}
