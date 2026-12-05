using CdrAttorneys.Api.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CdrAttorneys.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class ArticlesController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetAll([FromQuery] string? category)
    {
        var query = db.Articles.AsQueryable();

        if (!string.IsNullOrWhiteSpace(category) &&
            !string.Equals(category, "All", StringComparison.OrdinalIgnoreCase))
        {
            query = query.Where(a => a.Category == category);
        }

        var articles = await query
            .OrderByDescending(a => a.IsFeatured)
            .ThenByDescending(a => a.PublishedAt)
            .Select(a => new
            {
                a.Id,
                a.Slug,
                a.Title,
                a.Category,
                a.Excerpt,
                a.Author,
                a.ReadTimeMinutes,
                a.PublishedAt,
                a.IsFeatured,
                a.ImageUrl
            })
            .ToListAsync();

        return Ok(articles);
    }

    [HttpGet("{slug}")]
    public async Task<IActionResult> GetBySlug(string slug)
    {
        var article = await db.Articles
            .FirstOrDefaultAsync(a => a.Slug == slug);

        return article is null
            ? NotFound(new { message = "Article not found." })
            : Ok(article);
    }
}
