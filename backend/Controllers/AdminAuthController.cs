using System.Security.Cryptography;
using CdrAttorneys.Api.Data;
using CdrAttorneys.Api.Filters;
using CdrAttorneys.Api.Models;
using CdrAttorneys.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace CdrAttorneys.Api.Controllers;

[ApiController]
[Route("api/admin/auth")]
public class AdminAuthController(
    AppDbContext db,
    AuthService authService,
    AuthLockoutService lockoutService,
    EmailService emailService,
    IWebHostEnvironment env,
    ILogger<AdminAuthController> logger) : ControllerBase
{
    public const string SuperUserRecoveryEmail = "dane@groundworkwebcompany.com";

    public record LoginRequest(string Email, string Password);
    public record ForgotPasswordRequest(string Email);
    public record ResetPasswordRequest(string Email, string Token, string NewPassword);

    [HttpPost("login")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> Login([FromBody] LoginRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Password))
            return BadRequest(new { message = "Email and password are required." });

        var email = request.Email.Trim().ToLowerInvariant();
        var lockKey = $"admin:{email}";
        if (lockoutService.IsLockedOut(lockKey))
            return Unauthorized(new { message = "Invalid email or password." });

        var user = await db.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == email);
        if (user is null || !authService.VerifyPassword(user, request.Password))
        {
            var triggered = lockoutService.RecordFailure(lockKey);
            if (triggered)
            {
                db.PortalAuditLogs.Add(new PortalAuditLog
                {
                    TimestampUtc = DateTime.UtcNow,
                    ActorType = "Admin",
                    ActorEmail = email,
                    Action = "BRUTE_FORCE_LOCKOUT",
                    EntityType = "User",
                    EntityId = user?.Id.ToString() ?? "0",
                    Details = "Admin account locked for 15m after repeated failed logins",
                    IpAddress = Request.Headers["CF-Connecting-IP"].FirstOrDefault() ?? HttpContext.Connection.RemoteIpAddress?.ToString() ?? string.Empty
                });
                await db.SaveChangesAsync();
            }
            return Unauthorized(new { message = "Invalid email or password." });
        }

        if (!user.IsActive)
            return Unauthorized(new { message = "Invalid email or password." });

        lockoutService.RecordSuccess(lockKey);

        var context = await AuthService.LoadUserContextAsync(db, user.Id);
        if (context is null)
            return Unauthorized(new { message = "Unable to load user permissions." });

        var token = authService.CreateToken(user);
        return Ok(new
        {
            token,
            user = ToUserDto(context)
        });
    }

    [HttpGet("me")]
    [RequirePermission]
    public IActionResult Me()
    {
        var context = HttpContext.Items[RequirePermissionAttribute.AuthContextKey] as UserAuthContext;
        if (context is null) return Unauthorized();
        return Ok(ToUserDto(context));
    }

    [HttpPost("forgot-password")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> ForgotPassword([FromBody] ForgotPasswordRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Email))
            return BadRequest(new { message = "Email is required." });

        var email = request.Email.Trim().ToLowerInvariant();
        var user = await db.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == email && u.IsActive);

        if (user is null)
        {
            return Ok(new
            {
                message = $"If an active account exists for {request.Email}, a password reset token has been generated (super-user recovery contact: {SuperUserRecoveryEmail})."
            });
        }

        // Invalidate any previous unused tokens for this user
        var existing = await db.PasswordResetTokens
            .Where(t => t.UserId == user.Id && !t.Used)
            .ToListAsync();
        foreach (var item in existing) item.Used = true;

        var rawToken = Convert.ToHexString(RandomNumberGenerator.GetBytes(4)); // 8-char hex code
        var reset = new PasswordResetToken
        {
            UserId = user.Id,
            Token = rawToken,
            ExpiresAt = DateTime.UtcNow.AddMinutes(15),
            Used = false
        };

        db.PasswordResetTokens.Add(reset);
        await db.SaveChangesAsync();

        if (env.IsDevelopment())
        {
            logger.LogInformation("DEV PASSWORD RESET TOKEN for {Email}: {Token}", user.Email, rawToken);
        }
        else
        {
            logger.LogInformation("PASSWORD RESET REQUESTED for {Email} (Super-user recovery: {SuperEmail}).", user.Email, SuperUserRecoveryEmail);
        }

        var resetBody = $"""
            De Rose Attorneys Inc. — Admin Password Reset
            ------------------------------------------
            Account: {user.Email}
            Reset Code: {rawToken}
            Expires: 15 minutes

            If you did not request this reset, please contact {SuperUserRecoveryEmail}.
            """;
        var emailSent = await emailService.SendAsync(
            user.Email,
            "[CDR Attorneys Admin] Password Reset Code",
            resetBody);

        return Ok(new
        {
            message = emailSent
                ? $"Password reset code sent to {user.Email}."
                : $"Password reset token generated for {user.Email}. In production this is emailed via {SuperUserRecoveryEmail}; for local testing, see the reset code below.",
            superUserRecoveryEmail = SuperUserRecoveryEmail,
            emailSent,
            devResetToken = env.IsDevelopment() ? rawToken : null
        });
    }

    [HttpPost("reset-password")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Email) ||
            string.IsNullOrWhiteSpace(request.Token) ||
            string.IsNullOrWhiteSpace(request.NewPassword))
        {
            return BadRequest(new { message = "Email, reset token, and new password are required." });
        }

        if (request.NewPassword.Length < 8)
            return BadRequest(new { message = "New password must be at least 8 characters." });

        var email = request.Email.Trim().ToLowerInvariant();
        var user = await db.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == email && u.IsActive);
        if (user is null)
            return BadRequest(new { message = "Invalid reset request." });

        var tokenValue = request.Token.Trim().ToUpperInvariant();
        var resetToken = await db.PasswordResetTokens
            .Where(t => t.UserId == user.Id && !t.Used && t.Token == tokenValue)
            .OrderByDescending(t => t.CreatedAt)
            .FirstOrDefaultAsync();

        if (resetToken is null || resetToken.ExpiresAt < DateTime.UtcNow)
            return BadRequest(new { message = "Reset token is invalid or has expired." });

        user.PasswordHash = authService.HashPassword(user, request.NewPassword);
        user.TokenVersion++;
        resetToken.Used = true;
        await db.SaveChangesAsync();

        return Ok(new { message = "Password has been reset successfully. You can now sign in." });
    }

    private static object ToUserDto(UserAuthContext ctx) => new
    {
        id = ctx.User.Id,
        email = ctx.User.Email,
        fullName = ctx.User.FullName,
        isSuperUser = ctx.User.IsSuperUser,
        roles = ctx.DirectRoles,
        groups = ctx.Groups,
        permissions = ctx.Permissions.OrderBy(p => p).ToList()
    };
}
