import { MetadataRoute } from 'next'
 
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/studio/'],
    },
    // Chunked product sitemaps (app/sitemap.ts generateSitemaps):
    // /sitemap/0.xml = static routes, 1..N = product chunks
    sitemap: Array.from(
      { length: 1 + Math.ceil(62968 / 5000) },
      (_, i) => `https://www.hypeafnan.com/sitemap/${i}.xml`
    ),
  }
}
