using CdrAttorneys.Api.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CdrAttorneys.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class HealthController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get()
    {
        var canConnect = await db.Database.CanConnectAsync();
        if (!canConnect)
        {
            return StatusCode(503, new { status = "unhealthy", database = "disconnected" });
        }

        var practiceAreasCount = await db.PracticeAreas.CountAsync();
        var articlesCount = await db.Articles.CountAsync();
        var enquiriesCount = await db.Enquiries.CountAsync();
        var subscriptionsCount = await db.Subscriptions.CountAsync();

        return Ok(new
        {
            status = "healthy",
            database = "sqlite",
            counts = new
            {
                practiceAreas = practiceAreasCount,
                articles = articlesCount,
                enquiries = enquiriesCount,
                subscriptions = subscriptionsCount
            },
            timestamp = DateTime.UtcNow
        });
    }
}
