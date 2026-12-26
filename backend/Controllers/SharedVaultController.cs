using CdrAttorneys.Api.Data;
using CdrAttorneys.Api.Models;
using CdrAttorneys.Api.Services;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace CdrAttorneys.Api.Controllers;

[ApiController]
[Route("api/shared")]
public class SharedVaultController(AppDbContext db, VaultEncryptionService vault) : ControllerBase
{
    public record DownloadSharedRequest(string Password);

    private readonly PasswordHasher<VaultShareLink> _hasher = new();
    private string ClientIp => HttpContext.Connection.RemoteIpAddress?.ToString() ?? string.Empty;

    [HttpGet("{token}")]
    public async Task<IActionResult> GetMetadata(string token)
    {
        var link = await db.VaultShareLinks
            .AsNoTracking()
            .Include(l => l.Document)
                .ThenInclude(d => d.Matter)
            .FirstOrDefaultAsync(l => l.Token == token);

        if (link is null || link.IsRevoked || link.ExpiresAtUtc < DateTime.UtcNow || link.DownloadCount >= link.MaxDownloads)
        {
            return NotFound(new { message = "This secure link is invalid, expired, or has been revoked." });
        }

        return Ok(new
        {
            fileName = link.Document.OriginalFileName,
            sizeBytes = link.Document.SizeBytes,
            matterReference = link.Document.Matter.ReferenceNumber,
            recipientLabel = link.RecipientLabel,
            expiresAtUtc = link.ExpiresAtUtc,
            remainingDownloads = Math.Max(0, link.MaxDownloads - link.DownloadCount)
        });
    }

    [HttpPost("{token}/download")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> Download(string token, [FromBody] DownloadSharedRequest request)
    {
        var link = await db.VaultShareLinks
            .Include(l => l.Document)
                .ThenInclude(d => d.Matter)
            .FirstOrDefaultAsync(l => l.Token == token);

        if (link is null || link.IsRevoked || link.ExpiresAtUtc < DateTime.UtcNow || link.DownloadCount >= link.MaxDownloads)
        {
            return NotFound(new { message = "This secure link is invalid, expired, or has been revoked." });
        }

        var verify = _hasher.VerifyHashedPassword(link, link.PasswordHash, request.Password ?? string.Empty);
        if (verify == PasswordVerificationResult.Failed)
        {
            db.PortalAuditLogs.Add(new PortalAuditLog
            {
                TimestampUtc = DateTime.UtcNow,
                ActorType = "External",
                ActorEmail = link.RecipientLabel,
                Action = "EXTERNAL_SHARE_AUTH_FAILED",
                EntityType = "VaultShareLink",
                EntityId = link.Id.ToString(),
                Details = $"Wrong password for {link.Document.OriginalFileName} ({link.Document.Matter.ReferenceNumber})",
                IpAddress = ClientIp
            });
            await db.SaveChangesAsync();
            return Unauthorized(new { message = "Incorrect access password." });
        }

        var bytes = await vault.DecryptAsync(
            link.Document.StoredFileName,
            link.Document.EncryptionNonceBase64,
            link.Document.EncryptionTagBase64,
            link.Document.Sha256Hash);

        link.DownloadCount++;
        db.PortalAuditLogs.Add(new PortalAuditLog
        {
            TimestampUtc = DateTime.UtcNow,
            ActorType = "External",
            ActorEmail = link.RecipientLabel,
            Action = "EXTERNAL_SHARE_DOWNLOADED",
            EntityType = "VaultShareLink",
            EntityId = link.Id.ToString(),
            Details = $"Downloaded {link.Document.OriginalFileName} ({link.DownloadCount}/{link.MaxDownloads})",
            IpAddress = ClientIp
        });
        await db.SaveChangesAsync();

        Response.Headers.CacheControl = "no-store";
        return File(bytes, link.Document.ContentType, link.Document.OriginalFileName);
    }
}
