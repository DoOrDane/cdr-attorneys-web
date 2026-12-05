using CdrAttorneys.Api.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CdrAttorneys.Api.Controllers;

[ApiController]
[Route("api/practice-areas")]
public class PracticeAreasController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var items = await db.PracticeAreas
            .OrderBy(p => p.DisplayOrder)
            .ToListAsync();
        return Ok(items);
    }

    [HttpGet("{slug}")]
    public async Task<IActionResult> GetBySlug(string slug)
    {
        var item = await db.PracticeAreas
            .FirstOrDefaultAsync(p => p.Slug == slug);
        return item is null ? NotFound(new { message = "Practice area not found." }) : Ok(item);
    }
}
