using CdrAttorneys.Api.Data;
using CdrAttorneys.Api.Filters;
using CdrAttorneys.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CdrAttorneys.Api.Controllers;

[ApiController]
[Route("api/admin/roles")]
public class AdminRolesController(AppDbContext db) : ControllerBase
{
    public record UpsertRoleRequest(string Name, string Description, List<string> Permissions);

    [HttpGet("permissions")]
    [RequirePermission(Permissions.UsersRead)]
    public IActionResult GetAvailablePermissions()
    {
        var items = new[]
        {
            new { scope = "blog", label = "Blog & Resources", permissions = new[] { Permissions.BlogRead, Permissions.BlogCreate, Permissions.BlogUpdate, Permissions.BlogDelete } },
            new { scope = "content", label = "Website Copy & Practice Areas", permissions = new[] { Permissions.ContentRead, Permissions.ContentCreate, Permissions.ContentUpdate, Permissions.ContentDelete } },
            new { scope = "users", label = "Users, Groups & Roles", permissions = new[] { Permissions.UsersRead, Permissions.UsersCreate, Permissions.UsersUpdate, Permissions.UsersDelete } }
        };
        return Ok(items);
    }

    [HttpGet]
    [RequirePermission(Permissions.UsersRead)]
    public async Task<IActionResult> GetAll()
    {
        var roles = await db.Roles
            .OrderByDescending(r => r.IsSystem)
            .ThenBy(r => r.Name)
            .Select(r => new
            {
                r.Id,
                r.Name,
                r.Description,
                r.IsSystem,
                r.Permissions,
                r.CreatedAt,
                assignedUsersCount = r.UserRoles.Count,
                assignedGroupsCount = r.GroupRoles.Count
            })
            .ToListAsync();

        return Ok(roles);
    }

    [HttpPost]
    [RequirePermission(Permissions.UsersCreate)]
    public async Task<IActionResult> Create([FromBody] UpsertRoleRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
            return BadRequest(new { message = "Role name is required." });

        var name = request.Name.Trim();
        if (await db.Roles.AnyAsync(r => r.Name.ToLower() == name.ToLower()))
            return Conflict(new { message = $"Role '{name}' already exists." });

        var validPermissions = (request.Permissions ?? [])
            .Where(p => Permissions.All.Contains(p, StringComparer.OrdinalIgnoreCase))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        var role = new Role
        {
            Name = name,
            Description = request.Description?.Trim() ?? string.Empty,
            IsSystem = false,
            Permissions = validPermissions
        };

        db.Roles.Add(role);
        await db.SaveChangesAsync();

        return Created($"/api/admin/roles/{role.Id}", new
        {
            role.Id,
            role.Name,
            role.Description,
            role.IsSystem,
            role.Permissions,
            role.CreatedAt,
            assignedUsersCount = 0,
            assignedGroupsCount = 0
        });
    }

    [HttpPut("{id:int}")]
    [RequirePermission(Permissions.UsersUpdate)]
    public async Task<IActionResult> Update(int id, [FromBody] UpsertRoleRequest request)
    {
        var role = await db.Roles.FindAsync(id);
        if (role is null) return NotFound(new { message = "Role not found." });

        if (string.IsNullOrWhiteSpace(request.Name))
            return BadRequest(new { message = "Role name is required." });

        var name = request.Name.Trim();
        if (await db.Roles.AnyAsync(r => r.Name.ToLower() == name.ToLower() && r.Id != id))
            return Conflict(new { message = $"Role '{name}' already exists." });

        var validPermissions = (request.Permissions ?? [])
            .Where(p => Permissions.All.Contains(p, StringComparer.OrdinalIgnoreCase))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        role.Name = name;
        role.Description = request.Description?.Trim() ?? string.Empty;
        role.Permissions = validPermissions;

        await db.SaveChangesAsync();
        return Ok(new
        {
            role.Id,
            role.Name,
            role.Description,
            role.IsSystem,
            role.Permissions,
            role.CreatedAt
        });
    }

    [HttpDelete("{id:int}")]
    [RequirePermission(Permissions.UsersDelete)]
    public async Task<IActionResult> Delete(int id)
    {
        var role = await db.Roles.FindAsync(id);
        if (role is null) return NotFound(new { message = "Role not found." });

        if (role.IsSystem)
            return BadRequest(new { message = "System roles cannot be deleted." });

        db.Roles.Remove(role);
        await db.SaveChangesAsync();
        return NoContent();
    }
}
