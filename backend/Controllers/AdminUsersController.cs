using CdrAttorneys.Api.Data;
using CdrAttorneys.Api.Filters;
using CdrAttorneys.Api.Models;
using CdrAttorneys.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CdrAttorneys.Api.Controllers;

[ApiController]
[Route("api/admin/users")]
public class AdminUsersController(AppDbContext db, AuthService authService) : ControllerBase
{
    public record CreateUserRequest(
        string Email,
        string FullName,
        string Password,
        bool IsSuperUser,
        bool IsActive,
        List<int> RoleIds,
        List<int> GroupIds);

    public record UpdateUserRequest(
        string FullName,
        string? Password,
        bool IsSuperUser,
        bool IsActive,
        List<int> RoleIds,
        List<int> GroupIds);

    [HttpGet]
    [RequirePermission(Permissions.UsersRead)]
    public async Task<IActionResult> GetAll()
    {
        var users = await db.Users
            .Include(u => u.UserRoles).ThenInclude(ur => ur.Role)
            .Include(u => u.GroupMemberships).ThenInclude(gm => gm.UserGroup)
                .ThenInclude(g => g.GroupRoles).ThenInclude(gr => gr.Role)
            .OrderByDescending(u => u.IsSuperUser)
            .ThenBy(u => u.FullName)
            .ToListAsync();

        var result = users.Select(u =>
        {
            var effective = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            if (u.IsSuperUser)
            {
                foreach (var p in Permissions.All) effective.Add(p);
            }
            else
            {
                foreach (var ur in u.UserRoles)
                    foreach (var p in ur.Role.Permissions) effective.Add(p);
                foreach (var gm in u.GroupMemberships)
                    foreach (var gr in gm.UserGroup.GroupRoles)
                        foreach (var p in gr.Role.Permissions) effective.Add(p);
            }

            return new
            {
                u.Id,
                u.Email,
                u.FullName,
                u.IsSuperUser,
                u.IsActive,
                u.CreatedAt,
                roles = u.UserRoles.Select(ur => new { ur.Role.Id, ur.Role.Name }).ToList(),
                groups = u.GroupMemberships.Select(gm => new { gm.UserGroup.Id, gm.UserGroup.Name }).ToList(),
                effectivePermissions = effective.OrderBy(p => p).ToList()
            };
        });

        return Ok(result);
    }

    [HttpPost]
    [RequirePermission(Permissions.UsersCreate)]
    public async Task<IActionResult> Create([FromBody] CreateUserRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Email) ||
            string.IsNullOrWhiteSpace(request.FullName) ||
            string.IsNullOrWhiteSpace(request.Password))
        {
            return BadRequest(new { message = "Email, full name, and password are required." });
        }

        if (request.Password.Length < 8)
            return BadRequest(new { message = "Password must be at least 8 characters." });

        var current = HttpContext.Items[RequirePermissionAttribute.AuthContextKey] as UserAuthContext;
        if (request.IsSuperUser && current?.User.IsSuperUser != true)
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Only a Super User can create another Super User." });

        var email = request.Email.Trim().ToLowerInvariant();
        if (await db.Users.AnyAsync(u => u.Email.ToLower() == email))
            return Conflict(new { message = $"A user with email '{email}' already exists." });

        var user = new User
        {
            Email = email,
            FullName = request.FullName.Trim(),
            IsSuperUser = request.IsSuperUser,
            IsActive = request.IsActive
        };
        user.PasswordHash = authService.HashPassword(user, request.Password);

        foreach (var roleId in (request.RoleIds ?? []).Distinct())
        {
            if (await db.Roles.AnyAsync(r => r.Id == roleId))
                user.UserRoles.Add(new UserRole { RoleId = roleId });
        }

        foreach (var groupId in (request.GroupIds ?? []).Distinct())
        {
            if (await db.UserGroups.AnyAsync(g => g.Id == groupId))
                user.GroupMemberships.Add(new UserGroupMember { UserGroupId = groupId });
        }

        db.Users.Add(user);
        await db.SaveChangesAsync();

        var ctx = await AuthService.LoadUserContextAsync(db, user.Id);
        return Created($"/api/admin/users/{user.Id}", new
        {
            user.Id,
            user.Email,
            user.FullName,
            user.IsSuperUser,
            user.IsActive,
            user.CreatedAt,
            roles = ctx?.DirectRoles ?? [],
            groups = ctx?.Groups ?? [],
            effectivePermissions = ctx?.Permissions.OrderBy(p => p).ToList() ?? []
        });
    }

    [HttpPut("{id:int}")]
    [RequirePermission(Permissions.UsersUpdate)]
    public async Task<IActionResult> Update(int id, [FromBody] UpdateUserRequest request)
    {
        var user = await db.Users
            .Include(u => u.UserRoles)
            .Include(u => u.GroupMemberships)
            .FirstOrDefaultAsync(u => u.Id == id);

        if (user is null) return NotFound(new { message = "User not found." });

        var current = HttpContext.Items[RequirePermissionAttribute.AuthContextKey] as UserAuthContext;
        if ((user.IsSuperUser || request.IsSuperUser) && current?.User.IsSuperUser != true)
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Only a Super User can modify Super User accounts or status." });

        if (user.Email.Equals(AdminAuthController.SuperUserRecoveryEmail, StringComparison.OrdinalIgnoreCase) && !request.IsActive)
            return BadRequest(new { message = "The primary Super User account cannot be deactivated." });

        user.FullName = string.IsNullOrWhiteSpace(request.FullName) ? user.FullName : request.FullName.Trim();
        user.IsSuperUser = request.IsSuperUser;
        user.IsActive = request.IsActive;

        if (!string.IsNullOrWhiteSpace(request.Password))
        {
            if (request.Password.Length < 8)
                return BadRequest(new { message = "Password must be at least 8 characters." });
            user.PasswordHash = authService.HashPassword(user, request.Password);
        }

        user.UserRoles.Clear();
        foreach (var roleId in (request.RoleIds ?? []).Distinct())
        {
            if (await db.Roles.AnyAsync(r => r.Id == roleId))
                user.UserRoles.Add(new UserRole { UserId = user.Id, RoleId = roleId });
        }

        user.GroupMemberships.Clear();
        foreach (var groupId in (request.GroupIds ?? []).Distinct())
        {
            if (await db.UserGroups.AnyAsync(g => g.Id == groupId))
                user.GroupMemberships.Add(new UserGroupMember { UserId = user.Id, UserGroupId = groupId });
        }

        await db.SaveChangesAsync();

        var ctx = await AuthService.LoadUserContextAsync(db, user.Id);
        return Ok(new
        {
            user.Id,
            user.Email,
            user.FullName,
            user.IsSuperUser,
            user.IsActive,
            user.CreatedAt,
            roles = ctx?.DirectRoles ?? [],
            groups = ctx?.Groups ?? [],
            effectivePermissions = ctx?.Permissions.OrderBy(p => p).ToList() ?? []
        });
    }

    [HttpDelete("{id:int}")]
    [RequirePermission(Permissions.UsersDelete)]
    public async Task<IActionResult> Delete(int id)
    {
        var user = await db.Users.FindAsync(id);
        if (user is null) return NotFound(new { message = "User not found." });

        var current = HttpContext.Items[RequirePermissionAttribute.AuthContextKey] as UserAuthContext;
        if (current?.User.Id == id)
            return BadRequest(new { message = "You cannot delete your own account." });

        if (user.IsSuperUser)
            return BadRequest(new { message = "Super User accounts cannot be deleted." });

        db.Users.Remove(user);
        await db.SaveChangesAsync();
        return NoContent();
    }
}
