import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import ProductDetailClient from "../../../components/ProductDetailClient";
import type { Product } from "../../../components/ProductGrid";
import { getProductById } from "../../../lib/getProducts";
import { sanityClient } from "../../../../sanity/client";

// Cache pages for 24 hours (ISR) — matches the original intent above. On-demand ISR:
// first visit renders + caches, subsequent visits served from the edge.
export const revalidate = 86400;

interface PageProps {
  params: Promise<{ locale: string; productId: string }>;
}

// Shared lookup (used by the page AND generateMetadata so they agree on the product):
// Sanity first (tagged, 24h), JSON catalog as fallback. Failures are LOGGED —
// a silently-broken integration must not look like an empty catalog in prod.
async function lookupProduct(productId: string): Promise<Product | undefined> {
  let product: Product | undefined = undefined;

  try {
    const sanityId = productId.startsWith("sanity_") ? productId.replace("sanity_", "") : null;
    const query = sanityId
      ? `*[_type == "product" && _id == $id][0]{ _id, searchCode, category, subCategory, "images": images[].asset->url }`
      : `*[_type == "product" && searchCode == $code][0]{ _id, searchCode, category, subCategory, "images": images[].asset->url }`;
    const params = sanityId ? { id: sanityId } : { code: productId };
    const raw = await sanityClient.fetch(query, params, { next: { revalidate: 86400, tags: ['sanity-products'] } });
    if (raw) {
      product = {
        id: `sanity_${raw._id}`,
        goodsId: `sanity_${raw._id}`,
        searchCode: raw.searchCode,
        category: raw.category,
        subCategory: raw.subCategory,
        coverImage: raw.images?.[0],
        images: raw.images || [],
        _fromSanity: true,
      };
    }
  } catch (e) {
    // Sanity unavailable — degrade to the JSON catalog, but make it visible in logs
    console.error("Sanity product lookup failed, falling back to JSON:", e);
  }

  if (!product) {
    product = getProductById(productId);
  }

  return product;
}

// Per-product metadata: 62k pages previously inherited the homepage default
// title — the single biggest on-page SEO gap. Layout's title template appends
// "| HypeAfnan". Canonical is per-page (was hardcoded homepage for all routes).
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, productId } = await params;
  const product = await lookupProduct(productId);
  if (!product) return {};

  const title = product.searchCode || product.title || "Product";
  const description = [product.category, product.subCategory]
    .filter(Boolean)
    .join(" — ") || "Browse this product at HypeAfnan";

  return {
    title,
    description,
    alternates: { canonical: `/${locale}/product/${productId}` },
    openGraph: {
      title,
      description,
      images: product.coverImage ? [{ url: product.coverImage }] : undefined,
    },
  };
}

export default async function ProductDetailPage({ params }: PageProps) {
  const { locale, productId } = await params;
  setRequestLocale(locale);

  const product = await lookupProduct(productId);
  if (!product) {
    notFound();
  }

  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title || product.searchCode || "Product",
    sku: product.searchCode || undefined,
    image: product.coverImage ? [product.coverImage] : undefined,
    url: `https://www.hypeafnan.com/${locale}/product/${productId}`,
    brand: { "@type": "Brand", name: "HypeAfnan" },
  };

  return (
    <>
      {/* Product structured data — 62k pages had zero schema.org before */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(productJsonLd).replace(/</g, "\u003c"),
        }}
      />
      <ProductDetailClient product={product} />
    </>
  );
}
