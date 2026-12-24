using CdrAttorneys.Api.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CdrAttorneys.Api.Controllers;

[ApiController]
[Route("api/site-content")]
public class SiteContentController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var map = await db.SiteContents
            .ToDictionaryAsync(c => c.Key, c => c.Value);
        return Ok(map);
    }
}
