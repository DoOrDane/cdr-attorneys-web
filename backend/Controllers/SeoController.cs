using System.Security;
using System.Text;
using CdrAttorneys.Api.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CdrAttorneys.Api.Controllers;

[ApiController]
public class SeoController(AppDbContext db, IConfiguration config) : ControllerBase
{
    [HttpGet("/robots.txt")]
    [Produces("text/plain")]
    public IActionResult Robots()
    {
        if (config.GetValue<bool>("Staging:NoIndex"))
        {
            return Content("User-agent: *\nDisallow: /\n", "text/plain", Encoding.UTF8);
        }

        var baseUrl = $"{Request.Scheme}://{Request.Host}";
        var body = $"""
            User-agent: *
            Allow: /
            Disallow: /admin
            Disallow: /portal
            Disallow: /api/admin/
            Disallow: /api/portal/
            Disallow: /api/auth/
            Disallow: /api/enquiries

            Sitemap: {baseUrl}/sitemap.xml
            """;
        return Content(body, "text/plain", Encoding.UTF8);
    }

    [HttpGet("/sitemap.xml")]
    [Produces("application/xml")]
    public async Task<IActionResult> Sitemap()
    {
        var baseUrl = $"{Request.Scheme}://{Request.Host}";
        var practiceAreas = await db.PracticeAreas
            .OrderBy(p => p.DisplayOrder)
            .Select(p => p.Slug)
            .ToListAsync();

        var articleSlugs = await db.Articles
            .OrderByDescending(a => a.PublishedAt)
            .Select(a => a.Slug)
            .ToListAsync();

        var sb = new StringBuilder();
        sb.AppendLine("""<?xml version="1.0" encoding="UTF-8"?>""");
        sb.AppendLine("""<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">""");

        foreach (var path in new[]
        {
            "/",
            "/practice-areas",
            "/founder",
            "/resources",
            "/contact",
            "/privacy",
            "/south-african-lawyers-sandton",
            "/south-african-lawyers-johannesburg",
            "/south-african-lawyers-bedfordview",
            "/south-african-lawyers-chelsea-london",
            "/south-african-lawyers-manchester"
        })
        {
            sb.AppendLine($"  <url><loc>{SecurityElement.Escape(baseUrl + path)}</loc><changefreq>weekly</changefreq></url>");
        }

        foreach (var slug in practiceAreas)
        {
            sb.AppendLine($"  <url><loc>{SecurityElement.Escape($"{baseUrl}/practice-areas/{slug}")}</loc><changefreq>weekly</changefreq></url>");
        }

        foreach (var slug in articleSlugs)
        {
            sb.AppendLine($"  <url><loc>{SecurityElement.Escape($"{baseUrl}/resources/{slug}")}</loc><changefreq>monthly</changefreq></url>");
        }

        sb.AppendLine("</urlset>");
        return Content(sb.ToString(), "application/xml", Encoding.UTF8);
    }
}
