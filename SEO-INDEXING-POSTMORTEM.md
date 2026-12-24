# SEO & Indexing Post-Mortem — `deroseattorneys.co.za`

**Date:** 2026-12-21  
**Production Host:** `https://deroseattorneys.co.za` (`20.87.213.162`, Azure South Africa)

---

## 1. What Went Wrong in the Code (Root Causes)

Google's index displayed `"Unable to load practice areas from the server."` on both `/` and `/practice-areas`, and the site suffered slow first paint and weak indexing signals. The root causes were in the application code and edge caching configuration:

### 1.1 `robots.txt` Blocked Googlebot From Calling Public APIs (`Critical`)
- **File:** [SeoController.cs](backend/Controllers/SeoController.cs)
- **Bug:** `/robots.txt` contained `Disallow: /api/`.
- **Why it broke indexing:** Googlebot's Web Rendering Service enforces `robots.txt` on XHR/`fetch` requests made during JavaScript rendering. Because `/api/` was disallowed, Googlebot blocked Angular's own calls to `/api/practice-areas` and `/api/site-content`, causing Angular's error handler to render `<p class="status-note error">Unable to load practice areas from the server.</p>` directly into the indexed DOM.
- **Confirmed in Google Search Console** (cached crawl from `Dec 19, 2026, 4:16:40 PM` on `/practice-areas`):
  - `Page resources: 7/9 couldn't be loaded`
  - `Googlebot blocked by robots.txt` (XHR): `https://deroseattorneys.co.za/api/practice-areas`
  - `Googlebot blocked by robots.txt` (XHR): `https://deroseattorneys.co.za/api/site-content`

### 1.2 Cloudflare Edge Cache Served the Old `robots.txt` for 4 Hours
- **Observed Header:** `Cache-Control: max-age=14400`, `cf-cache-status: HIT`.
- **Impact:** After updating `robots.txt` on the origin server, Cloudflare continued serving the stale `Disallow: /api/` copy until a manual cache purge was performed.

### 1.3 Client-Only Data Fetching Caused Slow First Paint & Error Fallback Risk (`Critical`)
- **Files:** [api.service.ts](frontend/src/app/services/api.service.ts), [SpaSeoMiddleware.cs](backend/Middleware/SpaSeoMiddleware.cs)
- **Bug:** Even though `SpaSeoMiddleware.cs` already had database access during the initial HTML request, Angular booted with empty state and issued 3 separate client-side HTTP round-trips (~580–602 ms each to the South Africa VM):
  - `/api/practice-areas`: `0.60s` TTFB
  - `/api/site-content`: `0.58s` TTFB
  - `/api/articles`: `0.59s` TTFB
- **Impact:** Delayed First Contentful Paint / Largest Contentful Paint, and exposed loading/error fallback text whenever any XHR was blocked, slow, or failed during rendering.

### 1.4 Invalid Schema.org JSON-LD Property Names (`High`)
- **File:** [SpaSeoMiddleware.cs](backend/Middleware/SpaSeoMiddleware.cs)
- **Bug:** C# anonymous objects used `@context = ...` and `@type = ...`. In C#, `@` is only a keyword escape, so `System.Text.Json` serialized them as `"context"` and `"type"` instead of `"@context"` and `"@type"`.
- **Impact:** Search engines could not parse the server-injected `Service` schema on `/practice-areas/:slug` or `Article` schema on `/resources/:slug` as valid Schema.org JSON-LD.

### 1.5 Missing Response Compression, Static Asset Caching, and Oversized Images (`High`)
- **Files:** [Program.cs](backend/Program.cs), `frontend/public/assets/images/*`, [home.ts](frontend/src/app/pages/home/home.ts), [practice-areas.ts](frontend/src/app/pages/practice-areas/practice-areas.ts), [resources.ts](frontend/src/app/pages/resources/resources.ts)
- **Bug:**
  - `Program.cs` had no `AddResponseCompression` / `UseResponseCompression` middleware and no `Cache-Control` headers in `UseStaticFiles()`.
  - `sandton-architecture.jpg` (hero image) was `968 KB`, `executive-boardroom.jpg` was `755 KB`, and the 4 generated practice-area PNGs were `1.9–2.4 MB` each.
  - Below-the-fold images lacked `loading="lazy"` and hero images lacked `fetchpriority="high"`.

### 1.6 Incomplete Sitemap, Missing SSR Fallback, and Missing Page SEO Calls (`High`)
- **Files:** [SeoController.cs](backend/Controllers/SeoController.cs), [SpaSeoMiddleware.cs](backend/Middleware/SpaSeoMiddleware.cs), [resources.ts](frontend/src/app/pages/resources/resources.ts)
- **Bug:**
  - `/sitemap.xml` omitted `/resources` and all 7 `/resources/{slug}` articles (only 17 URLs listed instead of 25).
  - `/`, `/practice-areas`, and `/resources` initial HTML responses only contained `<h1>` and `<p>` with no semantic list of practice areas or articles.
  - `ResourcesComponent` did not call `SeoService.update()` to set page-specific metadata.

### 1.7 Metadata, Canonical Image URLs, Headers, and Snippet Bleed (`Medium`)
- **Files:** [index.html](frontend/src/index.html), [SpaSeoMiddleware.cs](backend/Middleware/SpaSeoMiddleware.cs), [cookie-consent.ts](frontend/src/app/components/cookie-consent/cookie-consent.ts), [contact.ts](frontend/src/app/pages/contact/contact.ts), [privacy.ts](frontend/src/app/pages/privacy/privacy.ts)
- **Bug:**
  - `og:image`, `twitter:image`, and icon links used relative paths instead of absolute URLs / root-prefixed paths.
  - `LegalService` JSON-LD omitted `email`, `address` (`PostalAddress`), and `openingHoursSpecification`.
  - `/practice-areas` and `/contact` used generic `<title>` tags (`Practice Areas | ...`, `Contact Us | ...`).
  - `/admin` and `404` responses relied only on `<meta name="robots">` without an HTTP `X-Robots-Tag: noindex, nofollow` header.
  - Cookie banner copy, contact form step counter (`Step 1 of 4` / `25%`), and internal admin/developer references on `/privacy` lacked `data-nosnippet`, allowing them to bleed into Google search snippets.

---

## 2. How Each Issue Was Fixed

| Area | File(s) | Fix Applied |
| --- | --- | --- |
| **`robots.txt` API access** | [SeoController.cs](backend/Controllers/SeoController.cs) | Replaced `Disallow: /api/` with targeted disallows (`/admin`, `/api/admin/`, `/api/auth/`, `/api/enquiries`) so public read APIs (`/api/practice-areas`, `/api/articles`, `/api/site-content`) are crawlable. Purged Cloudflare cache so the new file serves immediately. |
| **Zero-wait inline hydration + SSR fallback** | [SpaSeoMiddleware.cs](backend/Middleware/SpaSeoMiddleware.cs), [api.service.ts](frontend/src/app/services/api.service.ts) | Embedded `window.__CDR_INITIAL_DATA__` (`siteContent`, `practiceAreas`, and `articles`) directly into the HTML `<head>`, consumed synchronously by `ApiService` (`of(...)` with 0 ms initial wait). Added semantic SSR `<ul>` lists with links for practice areas on `/` & `/practice-areas` and articles on `/resources`. |
| **Valid Schema.org JSON-LD** | [SpaSeoMiddleware.cs](backend/Middleware/SpaSeoMiddleware.cs), [index.html](frontend/src/index.html) | Switched server-injected `Service` and `Article` JSON-LD from anonymous objects to `Dictionary<string, object>` so `"@context"` and `"@type"` serialize literally. Enriched `LegalService` JSON-LD with `email`, `PostalAddress` (`3 Hendrick Potgieter Street, Eastleigh, Edenvale, Gauteng, 1609, ZA`), and `openingHoursSpecification`. |
| **Compression & caching** | [Program.cs](backend/Program.cs) | Added Brotli + Gzip response compression (`UseResponseCompression`) and `Cache-Control` headers (`public, max-age=31536000, immutable` for hashed JS/CSS; `public, max-age=86400` for images). |
| **Image optimization & priority hints** | `frontend/public/assets/images/*`, [home.ts](frontend/src/app/pages/home/home.ts), [practice-areas.ts](frontend/src/app/pages/practice-areas/practice-areas.ts), [resources.ts](frontend/src/app/pages/resources/resources.ts) | Resized/compressed `sandton-architecture.jpg` (`968 KB` → `183 KB`), `executive-boardroom.jpg` (`755 KB` → `119 KB`), `contract-signing.jpg` (`669 KB` → `83 KB`), `johannesburg-courthouse.jpg` (`919 KB` → `168 KB`), and the 4 practice-area PNGs (`1.9–2.4 MB` → `939 KB–1.06 MB`). Added `fetchpriority="high"` on above-the-fold hero images and `loading="lazy"` on below-the-fold images. |
| **Sitemap & page metadata** | [SeoController.cs](backend/Controllers/SeoController.cs), [SpaSeoMiddleware.cs](backend/Middleware/SpaSeoMiddleware.cs), [practice-areas.ts](frontend/src/app/pages/practice-areas/practice-areas.ts), [contact.ts](frontend/src/app/pages/contact/contact.ts), [resources.ts](frontend/src/app/pages/resources/resources.ts), [index.html](frontend/src/index.html) | Added `/resources` and all 7 `/resources/{slug}` URLs to `/sitemap.xml` (now **25 URLs**). Updated `og:image`/`twitter:image` to absolute `https://deroseattorneys.co.za/cdr-icon-192.png` and icon hrefs to root-relative paths. Improved page titles for `/practice-areas` and `/contact`, and wired `SeoService.update()` in `ResourcesComponent`. |
| **`X-Robots-Tag` & snippet hygiene** | [SpaSeoMiddleware.cs](backend/Middleware/SpaSeoMiddleware.cs), [cookie-consent.ts](frontend/src/app/components/cookie-consent/cookie-consent.ts), [contact.ts](frontend/src/app/pages/contact/contact.ts), [privacy.ts](frontend/src/app/pages/privacy/privacy.ts) | Added HTTP header `X-Robots-Tag: noindex, nofollow` on `/admin` and `404` responses. Added `data-nosnippet` to the cookie consent popup, contact wizard step header, and internal `/admin` & super-admin disclosures on `/privacy`. |

---

## 3. Live & Google Search Console Verification

### Production HTTP Checks (`2026-12-21`)
- `https://deroseattorneys.co.za/`: `200`, `window.__CDR_INITIAL_DATA__` present, absolute `og:image`, `PostalAddress` schema present, `0` matches for `Unable to load`.
- `https://deroseattorneys.co.za/practice-areas`: `200`, updated `<title>` (`Corporate, Commercial & Civil Practice Areas | De Rose Attorneys Inc.`), SSR practice area list present, `window.__CDR_INITIAL_DATA__` present.
- `https://deroseattorneys.co.za/resources`: `200`, SSR article links present, `articles` array embedded in `window.__CDR_INITIAL_DATA__`.
- `https://deroseattorneys.co.za/resources/shareholder-agreements-protecting-your-business-from-day-one`: `200`, `"@context":"https://schema.org"` and `"@type":"Article"` confirmed.
- `https://deroseattorneys.co.za/practice-areas/corporate-commercial-law`: `200`, `"@context":"https://schema.org"` and `"@type":"Service"` confirmed.
- `https://deroseattorneys.co.za/contact`: `200`, updated `<title>` (`Contact a South African Commercial Attorney | De Rose Attorneys Inc.`).
- `https://deroseattorneys.co.za/admin`: `200`, `X-Robots-Tag: noindex, nofollow`.
- `https://deroseattorneys.co.za/robots.txt`: allows public read APIs; disallows `/admin`, `/api/admin/`, `/api/auth/`, `/api/enquiries`.
- `https://deroseattorneys.co.za/sitemap.xml`: `25` URLs.
- Asset headers: `main-*.js` served with `Content-Encoding: gzip` and `Cache-Control: public, max-age=31536000, immutable`; `sandton-architecture.jpg` served at `183,601` bytes with `Cache-Control: public, max-age=86400`.

### Google Search Console Verification (`sc-domain:deroseattorneys.co.za`)
- **Live Test on `/` (`Dec 21, 2026, 1:27 PM`):** `200 OK`, `All resources were loaded`, `No console messages`, practice-area rows rendered in `<body>`, `0` matches for `"Unable to load"`. **Indexing requested.**
- **Live Test on `/practice-areas` (`Dec 21, 2026, 1:39 PM`):** `200 OK`, `All resources were loaded`, `No console messages`, practice areas rendered in `<body>`, `0` matches for `"Unable to load"`. **Indexing requested.**
- **Why the public Google snippet can temporarily still show the old error:** Search Console's cached copy of `/practice-areas` is still from `Dec 19, 2026, 4:16:40 PM` (prior to the `robots.txt` cache purge and today's inline hydration deployment). Both `/` and `/practice-areas` are now in Google's priority crawl queue to replace the cached snippets.
