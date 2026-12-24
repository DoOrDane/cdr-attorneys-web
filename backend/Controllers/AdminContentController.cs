using CdrAttorneys.Api.Data;
using CdrAttorneys.Api.Filters;
using CdrAttorneys.Api.Models;
using CdrAttorneys.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CdrAttorneys.Api.Controllers;

[ApiController]
[Route("api/admin/content")]
public class AdminContentController(AppDbContext db) : ControllerBase
{
    public record UpdateSiteContentRequest(string Value, string? Label);
    public record UpsertPracticeAreaRequest(
        string Title,
        string Slug,
        string Summary,
        string Description,
        List<string> Services,
        string? ImageUrl,
        int DisplayOrder);

    [HttpGet("site")]
    [RequirePermission(Permissions.ContentRead)]
    public async Task<IActionResult> GetSiteContent()
    {
        var items = await db.SiteContents
            .OrderBy(c => c.Page)
            .ThenBy(c => c.DisplayOrder)
            .ToListAsync();
        return Ok(items);
    }

    [HttpPut("site/{id:int}")]
    [RequirePermission(Permissions.ContentUpdate)]
    public async Task<IActionResult> UpdateSiteContent(int id, [FromBody] UpdateSiteContentRequest request)
    {
        var item = await db.SiteContents.FindAsync(id);
        if (item is null) return NotFound(new { message = "Content item not found." });

        var auth = HttpContext.Items[RequirePermissionAttribute.AuthContextKey] as UserAuthContext;
        item.Value = request.Value?.Trim() ?? string.Empty;
        if (!string.IsNullOrWhiteSpace(request.Label)) item.Label = request.Label.Trim();
        item.UpdatedAt = DateTime.UtcNow;
        item.UpdatedBy = auth?.User.Email ?? "Admin";

        await db.SaveChangesAsync();
        return Ok(item);
    }

    [HttpGet("practice-areas")]
    [RequirePermission(Permissions.ContentRead)]
    public async Task<IActionResult> GetPracticeAreas()
    {
        var items = await db.PracticeAreas
            .OrderBy(p => p.DisplayOrder)
            .ToListAsync();
        return Ok(items);
    }

    [HttpPost("practice-areas")]
    [RequirePermission(Permissions.ContentCreate)]
    public async Task<IActionResult> CreatePracticeArea([FromBody] UpsertPracticeAreaRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Title) || string.IsNullOrWhiteSpace(request.Slug))
            return BadRequest(new { message = "Title and slug are required." });

        var slug = request.Slug.Trim().ToLowerInvariant();
        if (await db.PracticeAreas.AnyAsync(p => p.Slug == slug))
            return Conflict(new { message = $"Practice area slug '{slug}' already exists." });

        var item = new PracticeArea
        {
            Title = request.Title.Trim(),
            Slug = slug,
            Summary = request.Summary?.Trim() ?? string.Empty,
            Description = request.Description?.Trim() ?? string.Empty,
            Services = request.Services ?? [],
            ImageUrl = string.IsNullOrWhiteSpace(request.ImageUrl) ? "/assets/images/sandton-architecture.jpg" : request.ImageUrl.Trim(),
            DisplayOrder = request.DisplayOrder
        };

        db.PracticeAreas.Add(item);
        await db.SaveChangesAsync();
        return Created($"/api/admin/content/practice-areas/{item.Id}", item);
    }

    [HttpPut("practice-areas/{id:int}")]
    [RequirePermission(Permissions.ContentUpdate)]
    public async Task<IActionResult> UpdatePracticeArea(int id, [FromBody] UpsertPracticeAreaRequest request)
    {
        var item = await db.PracticeAreas.FindAsync(id);
        if (item is null) return NotFound(new { message = "Practice area not found." });

        if (string.IsNullOrWhiteSpace(request.Title))
            return BadRequest(new { message = "Title is required." });

        item.Title = request.Title.Trim();
        item.Summary = request.Summary?.Trim() ?? string.Empty;
        item.Description = request.Description?.Trim() ?? string.Empty;
        item.Services = request.Services ?? [];
        if (!string.IsNullOrWhiteSpace(request.ImageUrl)) item.ImageUrl = request.ImageUrl.Trim();
        item.DisplayOrder = request.DisplayOrder;

        await db.SaveChangesAsync();
        return Ok(item);
    }

    [HttpDelete("practice-areas/{id:int}")]
    [RequirePermission(Permissions.ContentDelete)]
    public async Task<IActionResult> DeletePracticeArea(int id)
    {
        var item = await db.PracticeAreas.FindAsync(id);
        if (item is null) return NotFound(new { message = "Practice area not found." });

        db.PracticeAreas.Remove(item);
        await db.SaveChangesAsync();
        return NoContent();
    }
}
