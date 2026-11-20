import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, '../public');
const sitemapPath = path.join(publicDir, 'sitemap.xml');

const BASE_URL = 'https://speakeasyvalencia.com';

// Canonical static routes and their SEO attributes
const STATIC_ROUTES = [
  { path: '/', priority: '1.0', changefreq: 'weekly', lastmod: '2026-11-20' },
  { path: '/experience', priority: '0.9', changefreq: 'weekly', lastmod: '2026-11-20' },
  { path: '/booking', priority: '0.9', changefreq: 'daily', lastmod: '2026-11-20' },
  { path: '/about', priority: '0.8', changefreq: 'monthly', lastmod: '2026-11-20' },
  { path: '/testimonials', priority: '0.7', changefreq: 'weekly', lastmod: '2026-11-20' },
  { path: '/blog', priority: '0.8', changefreq: 'daily', lastmod: '2026-11-20' },
  { path: '/language-tests', priority: '0.8', changefreq: 'monthly', lastmod: '2026-11-20' },
  { path: '/contact', priority: '0.7', changefreq: 'monthly', lastmod: '2026-11-20' },
  { path: '/privacy-policy', priority: '0.3', changefreq: 'yearly', lastmod: '2026-11-20' },
  { path: '/terms-of-service', priority: '0.3', changefreq: 'yearly', lastmod: '2026-11-20' },
  { path: '/cookie-policy', priority: '0.3', changefreq: 'yearly', lastmod: '2026-11-20' },
];

// Verified fallback published blog posts if API is offline during local build
const FALLBACK_BLOG_POSTS = [
  { slug: 'secret-to-perfect-valencian-socarrat', lastmod: '2026-10-04' },
  { slug: 'why-language-learning-at-the-dinner-table-works-faster', lastmod: '2026-10-04' },
  { slug: 'authentic-ingredients-of-paella-valenciana', lastmod: '2026-10-04' },
  { slug: 'locals-48-hour-guide-to-valencia', lastmod: '2026-10-04' },
  { slug: 'from-strangers-to-family-at-casa-magnolia', lastmod: '2026-10-04' },
];

async function fetchPublishedBlogPosts() {
  const apiCandidates = [
    process.env.VITE_API_URL ? `${process.env.VITE_API_URL}/blog?per_page=100` : null,
    'http://127.0.0.1:8000/api/blog?per_page=100',
    'https://speakeasyvalencia.com/api/blog?per_page=100',
  ].filter(Boolean);

  for (const endpoint of apiCandidates) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(endpoint, { signal: controller.signal });
      clearTimeout(timeout);

      if (res.ok) {
        const json = await res.json();
        const posts = json?.data?.posts || [];
        if (Array.isArray(posts) && posts.length > 0) {
          console.log(`Fetched ${posts.length} published blog posts from ${endpoint}`);
          return posts
            .filter((p) => Boolean(p.slug))
            .map((p) => {
              const dateSource = p.updated_at || p.published_at;
              const lastmod = dateSource ? dateSource.substring(0, 10) : '2026-10-04';
              return { slug: p.slug, lastmod };
            });
        }
      }
    } catch {
      // Continue to next candidate
    }
  }

  console.log('Using verified fallback list of published blog posts.');
  return FALLBACK_BLOG_POSTS;
}

function buildSitemapXml(staticRoutes, blogPosts) {
  const staticXml = staticRoutes
    .map(
      (r) => `  <url>
    <loc>${BASE_URL}${r.path}</loc>
    <lastmod>${r.lastmod}</lastmod>
    <changefreq>${r.changefreq}</changefreq>
    <priority>${r.priority}</priority>
  </url>`
    )
    .join('\n');

  const blogXml = blogPosts
    .map(
      (p) => `  <url>
    <loc>${BASE_URL}/blog/${p.slug}</loc>
    <lastmod>${p.lastmod}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <!-- Core Public Pages -->
${staticXml}

  <!-- Published Blog Posts -->
${blogXml}
</urlset>
`;
}

async function main() {
  const blogPosts = await fetchPublishedBlogPosts();
  const xml = buildSitemapXml(STATIC_ROUTES, blogPosts);

  if (!fs.existsSync(publicDir)) {
    fs.mkdirSync(publicDir, { recursive: true });
  }

  fs.writeFileSync(sitemapPath, xml, 'utf8');
  console.log(`Successfully generated sitemap.xml at ${sitemapPath}`);
}

main().catch((err) => {
  console.error('Failed to generate sitemap:', err);
  process.exit(1);
});
