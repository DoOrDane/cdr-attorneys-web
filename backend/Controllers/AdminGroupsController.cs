using CdrAttorneys.Api.Data;
using CdrAttorneys.Api.Filters;
using CdrAttorneys.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CdrAttorneys.Api.Controllers;

[ApiController]
[Route("api/admin/groups")]
public class AdminGroupsController(AppDbContext db) : ControllerBase
{
    public record UpsertGroupRequest(
        string Name,
        string Description,
        List<int> RoleIds,
        List<int> MemberUserIds);

    [HttpGet]
    [RequirePermission(Permissions.UsersRead)]
    public async Task<IActionResult> GetAll()
    {
        var groups = await db.UserGroups
            .Include(g => g.GroupRoles).ThenInclude(gr => gr.Role)
            .Include(g => g.Members).ThenInclude(m => m.User)
            .OrderBy(g => g.Name)
            .ToListAsync();

        var result = groups.Select(g => new
        {
            g.Id,
            g.Name,
            g.Description,
            g.CreatedAt,
            roles = g.GroupRoles.Select(gr => new { gr.Role.Id, gr.Role.Name, gr.Role.Permissions }).ToList(),
            members = g.Members.Select(m => new { m.User.Id, m.User.Email, m.User.FullName }).ToList()
        });

        return Ok(result);
    }

    [HttpPost]
    [RequirePermission(Permissions.UsersCreate)]
    public async Task<IActionResult> Create([FromBody] UpsertGroupRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
            return BadRequest(new { message = "Group name is required." });

        var name = request.Name.Trim();
        if (await db.UserGroups.AnyAsync(g => g.Name.ToLower() == name.ToLower()))
            return Conflict(new { message = $"User group '{name}' already exists." });

        var group = new UserGroup
        {
            Name = name,
            Description = request.Description?.Trim() ?? string.Empty
        };

        foreach (var roleId in (request.RoleIds ?? []).Distinct())
        {
            if (await db.Roles.AnyAsync(r => r.Id == roleId))
                group.GroupRoles.Add(new GroupRole { RoleId = roleId });
        }

        foreach (var userId in (request.MemberUserIds ?? []).Distinct())
        {
            if (await db.Users.AnyAsync(u => u.Id == userId))
                group.Members.Add(new UserGroupMember { UserId = userId });
        }

        db.UserGroups.Add(group);
        await db.SaveChangesAsync();

        var saved = await db.UserGroups
            .Include(g => g.GroupRoles).ThenInclude(gr => gr.Role)
            .Include(g => g.Members).ThenInclude(m => m.User)
            .FirstAsync(g => g.Id == group.Id);

        return Created($"/api/admin/groups/{group.Id}", new
        {
            saved.Id,
            saved.Name,
            saved.Description,
            saved.CreatedAt,
            roles = saved.GroupRoles.Select(gr => new { gr.Role.Id, gr.Role.Name, gr.Role.Permissions }).ToList(),
            members = saved.Members.Select(m => new { m.User.Id, m.User.Email, m.User.FullName }).ToList()
        });
    }

    [HttpPut("{id:int}")]
    [RequirePermission(Permissions.UsersUpdate)]
    public async Task<IActionResult> Update(int id, [FromBody] UpsertGroupRequest request)
    {
        var group = await db.UserGroups
            .Include(g => g.GroupRoles)
            .Include(g => g.Members)
            .FirstOrDefaultAsync(g => g.Id == id);

        if (group is null) return NotFound(new { message = "User group not found." });

        if (string.IsNullOrWhiteSpace(request.Name))
            return BadRequest(new { message = "Group name is required." });

        var name = request.Name.Trim();
        if (await db.UserGroups.AnyAsync(g => g.Name.ToLower() == name.ToLower() && g.Id != id))
            return Conflict(new { message = $"User group '{name}' already exists." });

        group.Name = name;
        group.Description = request.Description?.Trim() ?? string.Empty;

        group.GroupRoles.Clear();
        foreach (var roleId in (request.RoleIds ?? []).Distinct())
        {
            if (await db.Roles.AnyAsync(r => r.Id == roleId))
                group.GroupRoles.Add(new GroupRole { UserGroupId = group.Id, RoleId = roleId });
        }

        group.Members.Clear();
        foreach (var userId in (request.MemberUserIds ?? []).Distinct())
        {
            if (await db.Users.AnyAsync(u => u.Id == userId))
                group.Members.Add(new UserGroupMember { UserGroupId = group.Id, UserId = userId });
        }

        await db.SaveChangesAsync();

        var saved = await db.UserGroups
            .Include(g => g.GroupRoles).ThenInclude(gr => gr.Role)
            .Include(g => g.Members).ThenInclude(m => m.User)
            .FirstAsync(g => g.Id == group.Id);

        return Ok(new
        {
            saved.Id,
            saved.Name,
            saved.Description,
            saved.CreatedAt,
            roles = saved.GroupRoles.Select(gr => new { gr.Role.Id, gr.Role.Name, gr.Role.Permissions }).ToList(),
            members = saved.Members.Select(m => new { m.User.Id, m.User.Email, m.User.FullName }).ToList()
        });
    }

    [HttpDelete("{id:int}")]
    [RequirePermission(Permissions.UsersDelete)]
    public async Task<IActionResult> Delete(int id)
    {
        var group = await db.UserGroups.FindAsync(id);
        if (group is null) return NotFound(new { message = "User group not found." });

        db.UserGroups.Remove(group);
        await db.SaveChangesAsync();
        return NoContent();
    }
}
