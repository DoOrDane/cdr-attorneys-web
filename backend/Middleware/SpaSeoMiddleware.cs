using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;
using CdrAttorneys.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace CdrAttorneys.Api.Middleware;

public partial class SpaSeoMiddleware(RequestDelegate next, IWebHostEnvironment env, IConfiguration config)
{
    private const string CanonicalOrigin = "https://deroseattorneys.co.za";

    private static readonly Dictionary<string, (string Title, string Description, string H1, string Lead)> StaticRoutes =
        new(StringComparer.OrdinalIgnoreCase)
        {
            ["/"] = (
                "De Rose Attorneys Inc. | Corporate, Commercial & Civil Law — South Africa",
                "De Rose Attorneys Inc. is a South African law firm advising throughout South Africa and on international matters across corporate, commercial, labour, property, insolvency, and civil law.",
                "Corporate and commercial counsel, practised with clarity.",
                "De Rose Attorneys Inc. advises throughout South Africa as well as on international matters."
            ),
            ["/practice-areas"] = (
                "Corporate, Commercial & Civil Practice Areas | De Rose Attorneys Inc.",
                "Explore De Rose Attorneys Inc.'s South African legal services: corporate & commercial, contracts, litigation, debt recovery, labour, property, insolvency, and general civil law.",
                "Corporate, commercial & civil legal services.",
                "De Rose Attorneys Inc. advises throughout South Africa as well as on international matters."
            ),
            ["/contact"] = (
                "Contact a South African Commercial Attorney | De Rose Attorneys Inc.",
                "Arrange a confidential consultation with De Rose Attorneys Inc. advising throughout South Africa and on international matters.",
                "Contact Us",
                "Whether you have a quick commercial question or an urgent High Court matter, we are here to advise."
            ),
            ["/privacy"] = (
                "Privacy, POPIA & UK GDPR Notice | De Rose Attorneys Inc.",
                "POPIA and UK GDPR privacy notice for De Rose Attorneys Inc. covering South Africa data residency, Groundwork Web Company administration, and cookie usage.",
                "Privacy, POPIA & UK GDPR Notice",
                "How De Rose Attorneys Inc. protects personal information for clients and visitors in South Africa and abroad."
            ),
            ["/south-african-lawyers-sandton"] = (
                "South African Attorneys for Sandton | De Rose Attorneys Inc.",
                "De Rose Attorneys Inc. advises clients in Sandton on South African corporate, commercial, labour, property, insolvency, and civil law.",
                "South African Corporate & Commercial Attorneys for Clients in Sandton",
                "De Rose Attorneys Inc. practises exclusively South African law, advising individuals and businesses in Sandton."
            ),
            ["/south-african-lawyers-johannesburg"] = (
                "South African Attorneys for Johannesburg | De Rose Attorneys Inc.",
                "De Rose Attorneys Inc. advises clients in Johannesburg on South African corporate, commercial, labour, property, insolvency, and civil law.",
                "South African Corporate & Commercial Attorneys for Clients in Johannesburg",
                "De Rose Attorneys Inc. practises exclusively South African law, advising individuals and businesses in Johannesburg."
            ),
            ["/south-african-lawyers-bedfordview"] = (
                "South African Attorneys for Bedfordview | De Rose Attorneys Inc.",
                "De Rose Attorneys Inc. advises clients in Bedfordview on South African corporate, commercial, labour, property, insolvency, and civil law.",
                "South African Corporate & Commercial Attorneys for Clients in Bedfordview",
                "De Rose Attorneys Inc. practises exclusively South African law, advising individuals and businesses in Bedfordview."
            ),
            ["/south-african-lawyers-chelsea-london"] = (
                "South African Lawyers for Clients in Chelsea, London | De Rose Attorneys Inc.",
                "De Rose Attorneys Inc. advises South African nationals and businesses in Chelsea, London exclusively on South African corporate, commercial, labour, property, and civil law.",
                "South African Corporate & Commercial Attorneys for Clients in Chelsea, London",
                "De Rose Attorneys Inc. practises exclusively South African law, advising individuals and businesses in Chelsea, London."
            ),
            ["/south-african-lawyers-manchester"] = (
                "South African Lawyers for Clients in Manchester | De Rose Attorneys Inc.",
                "De Rose Attorneys Inc. advises South African nationals and businesses in Manchester exclusively on South African corporate, commercial, labour, property, and civil law.",
                "South African Corporate & Commercial Attorneys for Clients in Manchester",
                "De Rose Attorneys Inc. practises exclusively South African law, advising individuals and businesses in Manchester."
            ),
            ["/founder"] = (
                "Chad De Rose — Founder & Director | De Rose Attorneys Inc.",
                "Meet Chad De Rose, Founder and Director of De Rose Attorneys Inc. — South African corporate, commercial, and civil attorney.",
                "Meet the founder.",
                "Direct, commercially grounded legal counsel led by an admitted attorney of the High Court of South Africa."
            ),
            ["/resources"] = (
                "Resources & Insights | De Rose Attorneys Inc.",
                "Practical legal commentary from De Rose Attorneys Inc. on South African corporate, commercial, and civil law.",
                "Resources & Insights",
                "Practical legal commentary for South African business."
            ),
            ["/admin"] = (
                "Admin | De Rose Attorneys Inc.",
                "Internal administration portal for De Rose Attorneys Inc.",
                "De Rose Attorneys Inc. Administration",
                "Internal content and RBAC administration."
            ),
            ["/portal"] = (
                "Client Portal | De Rose Attorneys Inc.",
                "Encrypted private client portal for De Rose Attorneys Inc. clients.",
                "De Rose Attorneys Inc. Client Portal",
                "Private encrypted matter workspace."
            )
        };

    public async Task InvokeAsync(HttpContext context, AppDbContext db)
    {
        if (!HttpMethods.IsGet(context.Request.Method) && !HttpMethods.IsHead(context.Request.Method))
        {
            await next(context);
            return;
        }

        var path = context.Request.Path.Value ?? "/";
        if (path.StartsWith("/api", StringComparison.OrdinalIgnoreCase) ||
            Path.HasExtension(path))
        {
            await next(context);
            return;
        }

        var normalized = path.Length > 1 ? path.TrimEnd('/') : "/";

        string? title = null;
        string? description = null;
        string? h1 = null;
        string? lead = null;
        string robots = "index, follow";
        string? extraJsonLd = null;

        if (StaticRoutes.TryGetValue(normalized, out var meta))
        {
            (title, description, h1, lead) = meta;
            if (normalized.Equals("/admin", StringComparison.OrdinalIgnoreCase) ||
                normalized.Equals("/portal", StringComparison.OrdinalIgnoreCase))
            {
                robots = "noindex, nofollow";
            }
        }
        else if (normalized.StartsWith("/shared/", StringComparison.OrdinalIgnoreCase))
        {
            title = "Secure Document Download | De Rose Attorneys Inc.";
            description = "Encrypted external document exchange powered by De Rose Attorneys Inc.";
            h1 = "Secure Document Exchange";
            lead = "Enter the access password provided by your attorney to download this encrypted file.";
            robots = "noindex, nofollow";
        }
        else if (normalized.StartsWith("/practice-areas/", StringComparison.OrdinalIgnoreCase))
        {
            var slug = normalized["/practice-areas/".Length..];
            var area = await db.PracticeAreas.AsNoTracking().FirstOrDefaultAsync(p => p.Slug == slug);
            if (area is not null)
            {
                title = $"{area.Title} | De Rose Attorneys Inc.";
                description = area.Summary;
                h1 = area.Title;
                lead = area.Description;
                extraJsonLd = JsonSerializer.Serialize(new Dictionary<string, object>
                {
                    ["@context"] = "https://schema.org",
                    ["@type"] = "Service",
                    ["name"] = area.Title,
                    ["serviceType"] = area.Title,
                    ["description"] = area.Description,
                    ["areaServed"] = "South Africa",
                    ["provider"] = new Dictionary<string, object>
                    {
                        ["@type"] = "LegalService",
                        ["@id"] = "https://deroseattorneys.co.za/#legalservice",
                        ["name"] = "De Rose Attorneys Inc.",
                        ["url"] = CanonicalOrigin
                    }
                });
            }
        }
        else if (normalized.StartsWith("/resources/", StringComparison.OrdinalIgnoreCase))
        {
            var slug = normalized["/resources/".Length..];
            var article = await db.Articles.AsNoTracking().FirstOrDefaultAsync(a => a.Slug == slug);
            if (article is not null)
            {
                title = $"{article.Title} | De Rose Attorneys Inc.";
                description = article.Excerpt;
                h1 = article.Title;
                lead = article.Excerpt;
                extraJsonLd = JsonSerializer.Serialize(new Dictionary<string, object>
                {
                    ["@context"] = "https://schema.org",
                    ["@type"] = "Article",
                    ["headline"] = article.Title,
                    ["description"] = article.Excerpt,
                    ["datePublished"] = article.PublishedAt.ToString("yyyy-MM-ddTHH:mm:ssZ"),
                    ["author"] = new Dictionary<string, object>
                    {
                        ["@type"] = "Organization",
                        ["name"] = article.Author
                    },
                    ["publisher"] = new Dictionary<string, object>
                    {
                        ["@type"] = "LegalService",
                        ["@id"] = "https://deroseattorneys.co.za/#legalservice",
                        ["name"] = "De Rose Attorneys Inc.",
                        ["url"] = CanonicalOrigin,
                        ["logo"] = new Dictionary<string, object>
                        {
                            ["@type"] = "ImageObject",
                            ["url"] = $"{CanonicalOrigin}/cdr-icon-192.png"
                        }
                    }
                });
            }
        }

        if (title is null)
        {
            context.Response.StatusCode = StatusCodes.Status404NotFound;
            context.Response.Headers["X-Robots-Tag"] = "noindex, nofollow";
            context.Response.ContentType = "text/html; charset=utf-8";
            await context.Response.WriteAsync(BuildNotFoundHtml(normalized));
            return;
        }

        if (config.GetValue<bool>("Staging:NoIndex"))
        {
            robots = "noindex, nofollow";
        }

        if (robots.StartsWith("noindex", StringComparison.OrdinalIgnoreCase))
        {
            context.Response.Headers["X-Robots-Tag"] = "noindex, nofollow";
        }

        var indexPath = Path.Combine(env.WebRootPath ?? Path.Combine(env.ContentRootPath, "wwwroot"), "index.html");
        if (!File.Exists(indexPath))
        {
            await next(context);
            return;
        }

        var html = await File.ReadAllTextAsync(indexPath);
        var canonicalUrl = $"{CanonicalOrigin}{(normalized == "/" ? "/" : normalized)}";
        var encTitle = WebUtility.HtmlEncode(title);
        var encDesc = WebUtility.HtmlEncode(description ?? title);
        var encUrl = WebUtility.HtmlEncode(canonicalUrl);
        var encH1 = WebUtility.HtmlEncode(h1 ?? title);
        var encLead = WebUtility.HtmlEncode(lead ?? description ?? string.Empty);

        html = TitleRegex().Replace(html, $"<title>{encTitle}</title>", 1);
        html = MetaDescRegex().Replace(html, $"<meta name=\"description\" content=\"{encDesc}\">", 1);
        html = MetaRobotsRegex().Replace(html, $"<meta name=\"robots\" content=\"{robots}\">", 1);
        html = OgTitleRegex().Replace(html, $"<meta property=\"og:title\" content=\"{encTitle}\">", 1);
        html = OgDescRegex().Replace(html, $"<meta property=\"og:description\" content=\"{encDesc}\">", 1);

        var areas = await db.PracticeAreas.AsNoTracking().OrderBy(p => p.DisplayOrder).ToListAsync();
        var articles = await db.Articles.AsNoTracking().OrderByDescending(a => a.PublishedAt).ToListAsync();
        var siteContent = await db.SiteContents.AsNoTracking().ToDictionaryAsync(s => s.Key, s => s.Value);

        if (normalized.Equals("/founder", StringComparison.OrdinalIgnoreCase))
        {
            var founderName = siteContent.GetValueOrDefault("founder.name", "Chad De Rose");
            var founderRole = siteContent.GetValueOrDefault("founder.role", "Founder & Director · De Rose Attorneys Inc.");
            var founderBio1 = siteContent.GetValueOrDefault("founder.bio1", string.Empty);
            title = $"{founderName} — Founder & Director | De Rose Attorneys Inc.";
            description = string.IsNullOrWhiteSpace(founderBio1)
                ? $"Meet {founderName}, {founderRole}."
                : founderBio1;
            h1 = siteContent.GetValueOrDefault("founder.headline", "Meet the founder.");
            lead = siteContent.GetValueOrDefault("founder.lead", string.Empty);
            var personLd = new Dictionary<string, object>
            {
                ["@context"] = "https://schema.org",
                ["@type"] = "Person",
                ["name"] = founderName,
                ["jobTitle"] = founderRole,
                ["url"] = $"{CanonicalOrigin}/founder",
                ["worksFor"] = new Dictionary<string, object>
                {
                    ["@type"] = "LegalService",
                    ["@id"] = "https://deroseattorneys.co.za/#legalservice",
                    ["name"] = "De Rose Attorneys Inc.",
                    ["url"] = CanonicalOrigin
                }
            };
            var founderPhoto = siteContent.GetValueOrDefault("founder.photoUrl", string.Empty);
            if (!string.IsNullOrWhiteSpace(founderPhoto))
            {
                personLd["image"] = founderPhoto.StartsWith("http", StringComparison.OrdinalIgnoreCase)
                    ? founderPhoto
                    : $"{CanonicalOrigin}{(founderPhoto.StartsWith('/') ? founderPhoto : "/" + founderPhoto)}";
            }
            extraJsonLd = JsonSerializer.Serialize(personLd);
        }

        var headInject = $"""
              <link rel="canonical" href="{encUrl}">
              <meta property="og:url" content="{encUrl}">
              <meta name="twitter:title" content="{encTitle}">
              <meta name="twitter:description" content="{encDesc}">
            """;
        if (normalized.Equals("/founder", StringComparison.OrdinalIgnoreCase))
        {
            encTitle = WebUtility.HtmlEncode(title);
            encDesc = WebUtility.HtmlEncode(description ?? title);
            encH1 = WebUtility.HtmlEncode(h1 ?? title);
            encLead = WebUtility.HtmlEncode(lead ?? description ?? string.Empty);
            html = TitleRegex().Replace(html, $"<title>{encTitle}</title>", 1);
            html = MetaDescRegex().Replace(html, $"<meta name=\"description\" content=\"{encDesc}\">", 1);
            html = OgTitleRegex().Replace(html, $"<meta property=\"og:title\" content=\"{encTitle}\">", 1);
            html = OgDescRegex().Replace(html, $"<meta property=\"og:description\" content=\"{encDesc}\">", 1);
            headInject = $"""
                  <link rel="canonical" href="{encUrl}">
                  <meta property="og:url" content="{encUrl}">
                  <meta name="twitter:title" content="{encTitle}">
                  <meta name="twitter:description" content="{encDesc}">
                """;
        }
        if (!string.IsNullOrEmpty(extraJsonLd))
        {
            headInject += $"\n  <script type=\"application/ld+json\" id=\"dynamic-jsonld\">{extraJsonLd}</script>";
        }

        var initialPayload = new
        {
            siteContent,
            practiceAreas = areas.Select(a => new
            {
                id = a.Id,
                slug = a.Slug,
                title = a.Title,
                summary = a.Summary,
                description = a.Description,
                services = a.Services,
                imageUrl = a.ImageUrl,
                displayOrder = a.DisplayOrder
            }),
            articles = articles.Select(a => new
            {
                id = a.Id,
                slug = a.Slug,
                title = a.Title,
                category = a.Category,
                excerpt = a.Excerpt,
                author = a.Author,
                readTimeMinutes = a.ReadTimeMinutes,
                publishedAt = a.PublishedAt,
                isFeatured = a.IsFeatured,
                imageUrl = a.ImageUrl
            })
        };
        var initialJson = JsonSerializer.Serialize(initialPayload).Replace("</", "<\\/");
        headInject += $"\n  <script>window.__CDR_INITIAL_DATA__={initialJson};</script>";

        var extraBodyHtml = string.Empty;
        if ((normalized == "/" || normalized.Equals("/practice-areas", StringComparison.OrdinalIgnoreCase)) && areas.Count > 0)
        {
            var items = string.Join("", areas.Select(a =>
                $"<li><h2><a href=\"/practice-areas/{WebUtility.HtmlEncode(a.Slug)}\">{WebUtility.HtmlEncode(a.Title)}</a></h2><p>{WebUtility.HtmlEncode(a.Summary)}</p></li>"));
            extraBodyHtml = $"<section><ul>{items}</ul></section>";
        }
        else if (normalized.Equals("/resources", StringComparison.OrdinalIgnoreCase) && articles.Count > 0)
        {
            var items = string.Join("", articles.Select(a =>
                $"<li><h2><a href=\"/resources/{WebUtility.HtmlEncode(a.Slug)}\">{WebUtility.HtmlEncode(a.Title)}</a></h2><p>{WebUtility.HtmlEncode(a.Excerpt)}</p></li>"));
            extraBodyHtml = $"<section><ul>{items}</ul></section>";
        }
        else if (normalized.Equals("/founder", StringComparison.OrdinalIgnoreCase))
        {
            var fName = WebUtility.HtmlEncode(siteContent.GetValueOrDefault("founder.name", "Chad De Rose"));
            var fRole = WebUtility.HtmlEncode(siteContent.GetValueOrDefault("founder.role", "Founder & Director · De Rose Attorneys Inc."));
            var bios = new[] { "founder.bio1", "founder.bio2", "founder.bio3" }
                .Select(k => siteContent.GetValueOrDefault(k, string.Empty))
                .Where(v => !string.IsNullOrWhiteSpace(v))
                .Select(v => $"<p>{WebUtility.HtmlEncode(v)}</p>");
            extraBodyHtml = $"<section><h2>{fName}</h2><p>{fRole}</p>{string.Join("", bios)}</section>";
        }

        html = html.Replace("</head>", $"{headInject}\n</head>");
        html = html.Replace("<app-root></app-root>", $"<app-root><main><h1>{encH1}</h1><p>{encLead}</p>{extraBodyHtml}</main></app-root>");

        var isSensitiveSpa =
            normalized.StartsWith("/admin", StringComparison.OrdinalIgnoreCase) ||
            normalized.StartsWith("/portal", StringComparison.OrdinalIgnoreCase) ||
            normalized.StartsWith("/shared", StringComparison.OrdinalIgnoreCase);
        context.Response.Headers.CacheControl = isSensitiveSpa
            ? "no-store, no-cache, must-revalidate"
            : "no-cache";
        if (isSensitiveSpa)
        {
            context.Response.Headers.Pragma = "no-cache";
        }
        context.Response.StatusCode = StatusCodes.Status200OK;
        context.Response.ContentType = "text/html; charset=utf-8";
        await context.Response.WriteAsync(html);
    }

    private static string BuildNotFoundHtml(string path)
    {
        var encPath = WebUtility.HtmlEncode(path);
        return $$"""
            <!doctype html>
            <html lang="en">
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1">
              <title>Page Not Found | De Rose Attorneys Inc.</title>
              <meta name="robots" content="noindex, nofollow">
              <style>
                body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0b0c0e; color: #f4f5f8; font-family: system-ui, sans-serif; padding: 24px; }
                main { max-width: 520px; text-align: center; border: 1px solid #d6b97a; padding: 40px 32px; background: #14161a; }
                h1 { font-family: Georgia, serif; font-weight: 500; margin: 0 0 12px; }
                p { color: #b6bcc6; margin: 0 0 24px; }
                a { display: inline-block; padding: 12px 24px; background: #f4f5f8; color: #0b0c0e; text-decoration: none; font-weight: 700; font-size: 13px; text-transform: uppercase; letter-spacing: 0.1em; }
              </style>
            </head>
            <body>
              <main>
                <h1>404 &mdash; Page Not Found</h1>
                <p>The requested URL (<code>{{encPath}}</code>) does not exist on De Rose Attorneys Inc.</p>
                <a href="/">Return to Home</a>
              </main>
            </body>
            </html>
            """;
    }

    [GeneratedRegex("<title>.*?</title>", RegexOptions.Singleline)]
    private static partial Regex TitleRegex();

    [GeneratedRegex("<meta\\s+name=\"description\"[^>]*>", RegexOptions.IgnoreCase)]
    private static partial Regex MetaDescRegex();

    [GeneratedRegex("<meta\\s+name=\"robots\"[^>]*>", RegexOptions.IgnoreCase)]
    private static partial Regex MetaRobotsRegex();

    [GeneratedRegex("<meta\\s+property=\"og:title\"[^>]*>", RegexOptions.IgnoreCase)]
    private static partial Regex OgTitleRegex();

    [GeneratedRegex("<meta\\s+property=\"og:description\"[^>]*>", RegexOptions.IgnoreCase)]
    private static partial Regex OgDescRegex();
}
