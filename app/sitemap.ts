import { MetadataRoute } from 'next'
import { routing } from '../i18n/routing'
import { getAllProducts } from './lib/getProducts'

// Sitemap: 20 URLs before (home + search per locale) — all 62,968 product
// pages were invisible to search engines. Now chunked via generateSitemaps
// (Next emits /sitemap/<id>.xml per chunk; robots.ts lists them all).
// Product URLs use the default locale (en) as the canonical form.

const BASE_URL = 'https://www.hypeafnan.com'
const CHUNK_SIZE = 5000

interface SitemapChunk {
  id: number
}

export async function generateSitemaps(): Promise<SitemapChunk[]> {
  // Chunk 0 = the static routes (home/search per locale); 1..N = products
  const productCount = getAllProducts().length
  const productChunks = Math.ceil(productCount / CHUNK_SIZE)
  return Array.from({ length: 1 + productChunks }, (_, i) => ({ id: i }))
}

export default async function sitemap({
  id,
}: {
  id: number
}): Promise<MetadataRoute.Sitemap> {
  if (id === 0) {
    return routing.locales.flatMap((locale) => [
      {
        url: `${BASE_URL}/${locale}`,
        lastModified: new Date(),
        changeFrequency: 'daily' as const,
        priority: 1,
      },
      {
        url: `${BASE_URL}/${locale}/search`,
        lastModified: new Date(),
        changeFrequency: 'daily' as const,
        priority: 0.8,
      },
    ])
  }

  // Product chunks — lean index (module-cached, one read per build)
  const products = getAllProducts()
  const start = (id - 1) * CHUNK_SIZE
  const slice = products.slice(start, start + CHUNK_SIZE)

  return slice
    .map((p) => {
      const pid = p.goodsId || p.id
      if (!pid) return null
      return {
        url: `${BASE_URL}/en/product/${pid}`,
        changeFrequency: 'weekly' as const,
        priority: 0.6,
      }
    })
    .filter((e): e is NonNullable<typeof e> => e !== null)
}
