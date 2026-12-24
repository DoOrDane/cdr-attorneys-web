using System.Text.RegularExpressions;
using CdrAttorneys.Api.Data;
using CdrAttorneys.Api.Filters;
using CdrAttorneys.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CdrAttorneys.Api.Controllers;

[ApiController]
[Route("api/admin/articles")]
public partial class AdminArticlesController(AppDbContext db) : ControllerBase
{
    public record UpsertArticleRequest(
        string Title,
        string? Slug,
        string Category,
        string Excerpt,
        string Content,
        string Author,
        int ReadTimeMinutes,
        bool IsFeatured,
        string? ImageUrl,
        DateTime? PublishedAt);

    [HttpGet]
    [RequirePermission(Permissions.BlogRead)]
    public async Task<IActionResult> GetAll()
    {
        var articles = await db.Articles
            .OrderByDescending(a => a.PublishedAt)
            .ToListAsync();
        return Ok(articles);
    }

    [HttpGet("{id:int}")]
    [RequirePermission(Permissions.BlogRead)]
    public async Task<IActionResult> GetById(int id)
    {
        var article = await db.Articles.FindAsync(id);
        return article is null ? NotFound(new { message = "Article not found." }) : Ok(article);
    }

    [HttpPost]
    [RequirePermission(Permissions.BlogCreate)]
    public async Task<IActionResult> Create([FromBody] UpsertArticleRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Title) || string.IsNullOrWhiteSpace(request.Content))
            return BadRequest(new { message = "Title and content are required." });

        var baseSlug = string.IsNullOrWhiteSpace(request.Slug)
            ? Slugify(request.Title)
            : Slugify(request.Slug);

        var slug = baseSlug;
        var suffix = 2;
        while (await db.Articles.AnyAsync(a => a.Slug == slug))
        {
            slug = $"{baseSlug}-{suffix++}";
        }

        var article = new Article
        {
            Title = request.Title.Trim(),
            Slug = slug,
            Category = string.IsNullOrWhiteSpace(request.Category) ? "Corporate Law" : request.Category.Trim(),
            Excerpt = request.Excerpt?.Trim() ?? string.Empty,
            Content = request.Content.Trim(),
            Author = string.IsNullOrWhiteSpace(request.Author) ? "CDR Attorneys Inc." : request.Author.Trim(),
            ReadTimeMinutes = Math.Max(1, request.ReadTimeMinutes),
            IsFeatured = request.IsFeatured,
            ImageUrl = string.IsNullOrWhiteSpace(request.ImageUrl) ? "/assets/images/sandton-architecture.jpg" : request.ImageUrl.Trim(),
            PublishedAt = request.PublishedAt ?? DateTime.UtcNow
        };

        db.Articles.Add(article);
        await db.SaveChangesAsync();
        return CreatedAtAction(nameof(GetById), new { id = article.Id }, article);
    }

    [HttpPut("{id:int}")]
    [RequirePermission(Permissions.BlogUpdate)]
    public async Task<IActionResult> Update(int id, [FromBody] UpsertArticleRequest request)
    {
        var article = await db.Articles.FindAsync(id);
        if (article is null) return NotFound(new { message = "Article not found." });

        if (string.IsNullOrWhiteSpace(request.Title) || string.IsNullOrWhiteSpace(request.Content))
            return BadRequest(new { message = "Title and content are required." });

        if (!string.IsNullOrWhiteSpace(request.Slug))
        {
            var newSlug = Slugify(request.Slug);
            var conflict = await db.Articles.AnyAsync(a => a.Slug == newSlug && a.Id != id);
            if (conflict) return Conflict(new { message = $"Slug '{newSlug}' is already in use." });
            article.Slug = newSlug;
        }

        article.Title = request.Title.Trim();
        article.Category = string.IsNullOrWhiteSpace(request.Category) ? article.Category : request.Category.Trim();
        article.Excerpt = request.Excerpt?.Trim() ?? string.Empty;
        article.Content = request.Content.Trim();
        article.Author = string.IsNullOrWhiteSpace(request.Author) ? "CDR Attorneys Inc." : request.Author.Trim();
        article.ReadTimeMinutes = Math.Max(1, request.ReadTimeMinutes);
        article.IsFeatured = request.IsFeatured;
        if (!string.IsNullOrWhiteSpace(request.ImageUrl)) article.ImageUrl = request.ImageUrl.Trim();
        if (request.PublishedAt.HasValue) article.PublishedAt = request.PublishedAt.Value;

        await db.SaveChangesAsync();
        return Ok(article);
    }

    [HttpDelete("{id:int}")]
    [RequirePermission(Permissions.BlogDelete)]
    public async Task<IActionResult> Delete(int id)
    {
        var article = await db.Articles.FindAsync(id);
        if (article is null) return NotFound(new { message = "Article not found." });

        db.Articles.Remove(article);
        await db.SaveChangesAsync();
        return NoContent();
    }

    private static string Slugify(string text)
    {
        var lower = text.Trim().ToLowerInvariant();
        var cleaned = NonAlphanumericRegex().Replace(lower, "-").Trim('-');
        return string.IsNullOrWhiteSpace(cleaned) ? "article" : cleaned;
    }

    [GeneratedRegex("[^a-z0-9]+")]
    private static partial Regex NonAlphanumericRegex();
}
