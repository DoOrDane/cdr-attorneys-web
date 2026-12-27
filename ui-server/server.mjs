import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 5055);
const DIST_DIR = process.env.DIST_DIR || path.join(__dirname, 'browser');
const GW_API_URL = (process.env.GW_API_URL || 'https://staging-legal-api.groundworkwebcompany.com').replace(/\/+$/, '');
const GW_TENANT_SLUG = process.env.GW_TENANT_SLUG || 'derose-attorneys';
const STAGING_NOINDEX = (process.env.STAGING_NOINDEX || 'false').toLowerCase() === 'true';
const CANONICAL_ORIGIN = (process.env.CANONICAL_ORIGIN || 'https://deroseattorneys.co.za').replace(/\/+$/, '');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

const ROUTE_META = {
  '/': ['De Rose Attorneys Inc. | Corporate, Commercial & Civil Law — South Africa', 'De Rose Attorneys Inc. is a South African law firm advising throughout South Africa and on international matters.', 'Corporate and commercial counsel, practised with clarity.'],
  '/practice-areas': ['Corporate, Commercial & Civil Practice Areas | De Rose Attorneys Inc.', 'Explore De Rose Attorneys Inc. practice areas across corporate, commercial, litigation, labour, property, insolvency, and civil law.', 'Corporate, commercial & civil legal services.'],
  '/founder': ['Chad De Rose — Founder & Director | De Rose Attorneys Inc.', 'Meet Chad De Rose, Founder and Director of De Rose Attorneys Inc.', 'Meet the founder.'],
  '/resources': ['Resources & Insights | De Rose Attorneys Inc.', 'Practical legal commentary from De Rose Attorneys Inc.', 'Resources & Insights'],
  '/contact': ['Contact a South African Commercial Attorney | De Rose Attorneys Inc.', 'Arrange a confidential consultation with De Rose Attorneys Inc.', 'Contact Us'],
  '/privacy': ['Privacy, POPIA & UK GDPR Notice | De Rose Attorneys Inc.', 'POPIA and UK GDPR privacy notice for De Rose Attorneys Inc.', 'Privacy, POPIA & UK GDPR Notice'],
  '/portal': ['Client Portal | De Rose Attorneys Inc.', 'Encrypted private client portal powered by Groundwork Legal Platform.', 'De Rose Attorneys Inc. Client Portal'],
  '/admin': ['Admin | De Rose Attorneys Inc.', 'De Rose Attorneys Inc. workspace powered by Groundwork Legal Platform.', 'De Rose Attorneys Inc. Administration'],
};

const indexTemplate = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf-8');

let seoCache = { at: 0, siteContent: {}, practiceAreas: [], articles: [] };

async function fetchJson(urlPath) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3500);
  try {
    const res = await fetch(`${GW_API_URL}${urlPath}`, {
      headers: { 'X-Groundwork-Tenant': GW_TENANT_SLUG, Accept: 'application/json' },
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function getSeoData() {
  const now = Date.now();
  if (now - seoCache.at < 30_000) return seoCache;
  const [content, areas, articles] = await Promise.all([
    fetchJson('/api/site-content'),
    fetchJson('/api/practice-areas'),
    fetchJson('/api/articles'),
  ]);
  if (content || areas || articles) {
    seoCache = {
      at: now,
      siteContent: content ?? seoCache.siteContent,
      practiceAreas: Array.isArray(areas) ? areas : seoCache.practiceAreas,
      articles: Array.isArray(articles) ? articles : seoCache.articles,
    };
  }
  return seoCache;
}

function esc(v) {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function setSecurityHeaders(res) {
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader(
    'Content-Security-Policy',
    `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: ${GW_API_URL}; frame-src 'self' blob:; object-src 'self' blob:; connect-src 'self' ${GW_API_URL}; base-uri 'self'; form-action 'self'; frame-ancestors 'self'`
  );
  res.removeHeader('X-Powered-By');
}

function renderHtml(pathname, seo) {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : '/';
  const isPrivate = normalized.startsWith('/admin') || normalized.startsWith('/portal') || normalized.startsWith('/shared');
  const meta = ROUTE_META[normalized] || ['De Rose Attorneys Inc.', 'South African corporate, commercial, and civil law.', 'De Rose Attorneys Inc.'];
  const robots = STAGING_NOINDEX || isPrivate ? 'noindex, nofollow' : 'index, follow';

  const gwConfigJson = JSON.stringify({ apiBaseUrl: GW_API_URL, tenantSlug: GW_TENANT_SLUG }).replace(/<\//g, '<\\/');
  const initDataJson = JSON.stringify({
    siteContent: seo.siteContent,
    practiceAreas: seo.practiceAreas,
    articles: seo.articles,
  }).replace(/<\//g, '<\\/');

  let html = indexTemplate;
  html = html.replace(/<title>[^<]*<\/title>/i, `<title>${esc(meta[0])}</title>`);
  const inject = [
    `<meta name="description" content="${esc(meta[1])}">`,
    `<meta name="robots" content="${robots}">`,
    !STAGING_NOINDEX && !isPrivate ? `<link rel="canonical" href="${esc(CANONICAL_ORIGIN + normalized)}">` : '',
    `<script>window.__GW_CONFIG__=${gwConfigJson};</script>`,
    `<script>window.__CDR_INITIAL_DATA__=${initDataJson};</script>`,
  ]
    .filter(Boolean)
    .join('\n  ');

  html = html.replace('</head>', `  ${inject}\n</head>`);
  return { html, isPrivate, robots };
}

const server = http.createServer(async (req, res) => {
  setSecurityHeaders(res);
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(url.pathname);

  if (pathname === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'healthy', service: 'De Rose UI Server', apiBaseUrl: GW_API_URL, tenant: GW_TENANT_SLUG }));
    return;
  }

  if (pathname === '/robots.txt') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(
      STAGING_NOINDEX
        ? 'User-agent: *\nDisallow: /\n'
        : `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /portal\nDisallow: /shared\nSitemap: ${CANONICAL_ORIGIN}/sitemap.xml\n`
    );
    return;
  }

  if (pathname === '/sitemap.xml') {
    const seo = await getSeoData();
    const urls = [
      '/',
      '/practice-areas',
      '/founder',
      '/resources',
      '/contact',
      '/privacy',
      ...seo.practiceAreas.map((a) => `/practice-areas/${a.slug}`),
      ...seo.articles.map((a) => `/resources/${a.slug}`),
    ];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map((u) => `  <url><loc>${esc(CANONICAL_ORIGIN + u)}</loc></url>`)
      .join('\n')}\n</urlset>\n`;
    res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8' });
    res.end(xml);
    return;
  }

  // Static files inside dist/frontend/browser
  if (pathname !== '/' && path.extname(pathname)) {
    const safePath = path.normalize(path.join(DIST_DIR, pathname));
    if (!safePath.startsWith(DIST_DIR) || !fs.existsSync(safePath) || !fs.statSync(safePath).isFile()) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const ext = path.extname(safePath).toLowerCase();
    const isHashed = /-[A-Za-z0-9_-]{8}\.(js|css)$/.test(path.basename(safePath));
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': isHashed ? 'public, max-age=31536000, immutable' : 'public, max-age=86400',
    });
    fs.createReadStream(safePath).pipe(res);
    return;
  }

  const seo = await getSeoData();
  const { html, isPrivate, robots } = renderHtml(pathname, seo);
  res.setHeader('X-Robots-Tag', robots);
  res.setHeader('Cache-Control', isPrivate ? 'no-store, no-cache, must-revalidate' : 'no-cache');
  if (isPrivate) res.setHeader('Pragma', 'no-cache');
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`De Rose UI server listening on :${PORT} -> API=${GW_API_URL} (tenant=${GW_TENANT_SLUG}, noindex=${STAGING_NOINDEX})`);
});
