using CdrAttorneys.Api.Data;
using CdrAttorneys.Api.Models;
using CdrAttorneys.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CdrAttorneys.Api.Controllers;

[ApiController]
[Route("api/portal")]
public class ClientPortalController(
    AppDbContext db,
    AuthService authService,
    VaultEncryptionService vault,
    IConfiguration config) : ControllerBase
{
    private const long MaxDocSizeBytes = 15 * 1024 * 1024;
    private static readonly HashSet<string> AllowedDocExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".pdf", ".docx", ".doc", ".xlsx", ".xls", ".jpg", ".jpeg", ".png", ".webp", ".txt"
    };

    public record LoginRequest(string Email, string Password);
    public record ChangePasswordRequest(string CurrentPassword, string NewPassword);
    public record PostMessageRequest(string Body);

    private string ClientIp => HttpContext.Connection.RemoteIpAddress?.ToString() ?? string.Empty;

    private async Task<PortalClient?> GetAuthenticatedClientAsync()
    {
        var header = Request.Headers.Authorization.FirstOrDefault();
        if (string.IsNullOrWhiteSpace(header) || !header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
            return null;

        var token = header["Bearer ".Length..].Trim();
        var payload = authService.ValidateClientToken(token);
        if (payload is null) return null;

        var client = await db.PortalClients.FirstOrDefaultAsync(c => c.Id == payload.ClientId && c.IsActive);
        return client;
    }

    private async Task WriteAuditAsync(string actorEmail, string action, string entityType, string entityId, string details)
    {
        db.PortalAuditLogs.Add(new PortalAuditLog
        {
            TimestampUtc = DateTime.UtcNow,
            ActorType = "Client",
            ActorEmail = actorEmail,
            Action = action,
            EntityType = entityType,
            EntityId = entityId,
            Details = details,
            IpAddress = ClientIp
        });
        await db.SaveChangesAsync();
    }

    [HttpGet("config")]
    public IActionResult GetConfig()
    {
        return Ok(new
        {
            docuSealUrl = config["Portal:DocuSealUrl"] ?? "https://staging-sign.deroseattorneys.co.za",
            nextcloudUrl = config["Portal:NextcloudUrl"] ?? "https://staging-vault.deroseattorneys.co.za",
            isStaging = config.GetValue<bool>("Staging:NoIndex")
        });
    }

    [HttpPost("auth/login")]
    public async Task<IActionResult> Login([FromBody] LoginRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Password))
            return BadRequest(new { message = "Email and password are required." });

        var email = request.Email.Trim().ToLowerInvariant();
        var client = await db.PortalClients.FirstOrDefaultAsync(c => c.Email == email);
        if (client is null || !client.IsActive || !authService.VerifyClientPassword(client, request.Password))
        {
            await WriteAuditAsync(email, "CLIENT_LOGIN_FAILED", "PortalClient", client?.Id.ToString() ?? "0", "Invalid credentials or suspended account");
            return Unauthorized(new { message = "Invalid email or password." });
        }

        client.LastLoginAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        await WriteAuditAsync(client.Email, "CLIENT_LOGIN", "PortalClient", client.Id.ToString(), "Signed in to client portal");

        var token = authService.CreateClientToken(client);
        return Ok(new
        {
            token,
            client = new
            {
                client.Id,
                client.FullName,
                client.CompanyName,
                client.Email,
                client.Phone,
                client.MustChangePassword,
                client.NextcloudFolderUrl
            }
        });
    }

    [HttpPost("auth/change-password")]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest request)
    {
        var client = await GetAuthenticatedClientAsync();
        if (client is null) return Unauthorized(new { message = "Please sign in again." });

        if (!authService.VerifyClientPassword(client, request.CurrentPassword))
            return BadRequest(new { message = "Current password is incorrect." });

        if (string.IsNullOrWhiteSpace(request.NewPassword) || request.NewPassword.Length < 10)
            return BadRequest(new { message = "New password must be at least 10 characters long." });

        client.PasswordHash = authService.HashClientPassword(client, request.NewPassword);
        client.MustChangePassword = false;
        await db.SaveChangesAsync();
        await WriteAuditAsync(client.Email, "CLIENT_PASSWORD_CHANGED", "PortalClient", client.Id.ToString(), "Client replaced temporary/existing password");

        return Ok(new { message = "Password updated successfully.", mustChangePassword = false });
    }

    [HttpGet("me")]
    public async Task<IActionResult> GetDashboard()
    {
        var client = await GetAuthenticatedClientAsync();
        if (client is null) return Unauthorized(new { message = "Please sign in to access your portal." });

        var matters = await db.LegalMatters
            .AsNoTracking()
            .Where(m => m.ClientId == client.Id)
            .OrderByDescending(m => m.UpdatedAt)
            .Select(m => new
            {
                m.Id,
                m.ReferenceNumber,
                m.Title,
                m.PracticeArea,
                m.Status,
                m.ProgressPercent,
                m.LeadAttorney,
                m.NextMilestoneTitle,
                m.NextMilestoneDate,
                m.UpdatedAt,
                PendingFicaCount = m.FicaItems.Count(f => f.Status == "Pending" || f.Status == "ActionRequired"),
                PendingSignatureCount = m.Signatures.Count(s => s.Status == "Pending" || s.Status == "Viewed"),
                VisibleDocumentCount = m.Documents.Count(d => d.IsClientVisible)
            })
            .ToListAsync();

        return Ok(new
        {
            client = new
            {
                client.Id,
                client.FullName,
                client.CompanyName,
                client.Email,
                client.Phone,
                client.MustChangePassword,
                client.NextcloudFolderUrl
            },
            summary = new
            {
                activeMatters = matters.Count,
                pendingFica = matters.Sum(m => m.PendingFicaCount),
                pendingSignatures = matters.Sum(m => m.PendingSignatureCount),
                totalDocuments = matters.Sum(m => m.VisibleDocumentCount)
            },
            matters
        });
    }

    [HttpGet("matters/{id:int}")]
    public async Task<IActionResult> GetMatter(int id)
    {
        var client = await GetAuthenticatedClientAsync();
        if (client is null) return Unauthorized(new { message = "Please sign in." });

        var matter = await db.LegalMatters
            .AsNoTracking()
            .Include(m => m.Milestones)
            .Include(m => m.FicaItems)
            .Include(m => m.Documents)
            .Include(m => m.Signatures)
            .Include(m => m.Messages)
            .Include(m => m.LedgerEntries)
            .FirstOrDefaultAsync(m => m.Id == id && m.ClientId == client.Id);

        if (matter is null) return NotFound(new { message = "Matter not found." });

        var deposited = matter.LedgerEntries
            .Where(e => e.EntryType is "RetainerDeposit" or "Payment")
            .Sum(e => e.AmountZar);
        var billed = matter.LedgerEntries
            .Where(e => e.EntryType is "FeeBilled" or "Disbursement")
            .Sum(e => e.AmountZar);

        return Ok(new
        {
            matter.Id,
            matter.ReferenceNumber,
            matter.Title,
            matter.PracticeArea,
            matter.Status,
            matter.ProgressPercent,
            matter.LeadAttorney,
            matter.Summary,
            matter.NextMilestoneTitle,
            matter.NextMilestoneDate,
            matter.UpdatedAt,
            Milestones = matter.Milestones
                .Where(x => x.IsClientVisible)
                .OrderByDescending(x => x.EventDate)
                .Select(x => new { x.Id, x.Title, x.Description, x.EventDate, x.IsCompleted }),
            FicaItems = matter.FicaItems
                .OrderBy(x => x.Id)
                .Select(x => new { x.Id, x.RequirementName, x.Status, x.Notes, x.LinkedDocumentId, x.UpdatedAt }),
            Documents = matter.Documents
                .Where(x => x.IsClientVisible)
                .OrderByDescending(x => x.UploadedAt)
                .Select(x => new { x.Id, x.OriginalFileName, x.ContentType, x.SizeBytes, x.Sha256Hash, x.Category, x.UploadedByRole, x.UploadedByName, x.UploadedAt }),
            Signatures = matter.Signatures
                .OrderByDescending(x => x.RequestedAt)
                .Select(x => new { x.Id, x.Title, x.Status, x.SigningUrl, x.ExternalProvider, x.RequestedAt, x.SignedAt }),
            Messages = matter.Messages
                .OrderBy(x => x.CreatedAt)
                .Select(x => new { x.Id, x.SenderRole, x.SenderName, x.Body, x.CreatedAt }),
            LedgerEntries = matter.LedgerEntries
                .OrderByDescending(x => x.EntryDate)
                .Select(x => new { x.Id, x.EntryType, x.Description, x.AmountZar, x.EntryDate, x.Reference }),
            BillingSummary = new
            {
                RetainerDepositedZar = deposited,
                BilledToDateZar = billed,
                TrustBalanceZar = deposited - billed
            }
        });
    }

    [HttpPost("matters/{id:int}/documents")]
    [RequestSizeLimit(MaxDocSizeBytes)]
    public async Task<IActionResult> UploadDocument(
        int id,
        IFormFile? file,
        [FromForm] string? category,
        [FromForm] int? ficaItemId)
    {
        var client = await GetAuthenticatedClientAsync();
        if (client is null) return Unauthorized(new { message = "Please sign in." });

        var matter = await db.LegalMatters.FirstOrDefaultAsync(m => m.Id == id && m.ClientId == client.Id);
        if (matter is null) return NotFound(new { message = "Matter not found." });

        if (file is null || file.Length == 0) return BadRequest(new { message = "Please select a file." });
        if (file.Length > MaxDocSizeBytes) return BadRequest(new { message = "File must be 15 MB or smaller." });

        var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (!AllowedDocExtensions.Contains(ext))
            return BadRequest(new { message = "Allowed types: PDF, DOCX, DOC, XLSX, XLS, JPG, PNG, WebP, TXT." });

        await using var stream = file.OpenReadStream();
        var encrypted = await vault.EncryptAndSaveAsync(stream);

        var doc = new EncryptedDocument
        {
            MatterId = id,
            OriginalFileName = Path.GetFileName(file.FileName),
            StoredFileName = encrypted.StoredFileName,
            ContentType = string.IsNullOrWhiteSpace(file.ContentType) ? "application/octet-stream" : file.ContentType,
            SizeBytes = encrypted.SizeBytes,
            Sha256Hash = encrypted.Sha256Hash,
            EncryptionNonceBase64 = encrypted.NonceBase64,
            EncryptionTagBase64 = encrypted.TagBase64,
            Category = string.IsNullOrWhiteSpace(category) ? (ficaItemId.HasValue ? "FICA" : "Client Upload") : category.Trim(),
            IsClientVisible = true,
            UploadedByRole = "Client",
            UploadedByName = client.FullName,
            UploadedAt = DateTime.UtcNow
        };
        matter.UpdatedAt = DateTime.UtcNow;
        db.EncryptedDocuments.Add(doc);
        await db.SaveChangesAsync();

        if (ficaItemId.HasValue)
        {
            var fica = await db.MatterFicaItems.FirstOrDefaultAsync(f => f.Id == ficaItemId.Value && f.MatterId == id);
            if (fica is not null)
            {
                fica.LinkedDocumentId = doc.Id;
                fica.Status = "Submitted";
                fica.UpdatedAt = DateTime.UtcNow;
                await db.SaveChangesAsync();
            }
        }

        await WriteAuditAsync(client.Email, "CLIENT_DOCUMENT_UPLOADED", "EncryptedDocument", doc.Id.ToString(), $"{matter.ReferenceNumber}: {doc.OriginalFileName} (AES-256-GCM)");

        return Ok(new
        {
            doc.Id,
            doc.OriginalFileName,
            doc.ContentType,
            doc.SizeBytes,
            doc.Sha256Hash,
            doc.Category,
            doc.UploadedByRole,
            doc.UploadedByName,
            doc.UploadedAt
        });
    }

    [HttpGet("documents/{docId:int}/download")]
    public async Task<IActionResult> DownloadDocument(int docId)
    {
        var client = await GetAuthenticatedClientAsync();
        if (client is null) return Unauthorized(new { message = "Please sign in." });

        var doc = await db.EncryptedDocuments
            .Include(d => d.Matter)
            .FirstOrDefaultAsync(d => d.Id == docId && d.Matter.ClientId == client.Id && d.IsClientVisible);
        if (doc is null) return NotFound(new { message = "Document not found." });

        var bytes = await vault.DecryptAsync(doc.StoredFileName, doc.EncryptionNonceBase64, doc.EncryptionTagBase64, doc.Sha256Hash);
        await WriteAuditAsync(client.Email, "CLIENT_DOCUMENT_DOWNLOADED", "EncryptedDocument", doc.Id.ToString(), $"Downloaded {doc.OriginalFileName}");

        Response.Headers.CacheControl = "no-store";
        return File(bytes, doc.ContentType, doc.OriginalFileName);
    }

    [HttpPost("matters/{id:int}/messages")]
    public async Task<IActionResult> PostMessage(int id, [FromBody] PostMessageRequest request)
    {
        var client = await GetAuthenticatedClientAsync();
        if (client is null) return Unauthorized(new { message = "Please sign in." });

        var matter = await db.LegalMatters.FirstOrDefaultAsync(m => m.Id == id && m.ClientId == client.Id);
        if (matter is null) return NotFound(new { message = "Matter not found." });
        if (string.IsNullOrWhiteSpace(request.Body)) return BadRequest(new { message = "Message cannot be empty." });

        var msg = new MatterMessage
        {
            MatterId = id,
            SenderRole = "Client",
            SenderName = client.FullName,
            Body = request.Body.Trim(),
            CreatedAt = DateTime.UtcNow
        };
        matter.UpdatedAt = DateTime.UtcNow;
        db.MatterMessages.Add(msg);
        await db.SaveChangesAsync();
        await WriteAuditAsync(client.Email, "CLIENT_MESSAGE_SENT", "MatterMessage", msg.Id.ToString(), $"Message on {matter.ReferenceNumber}");

        return Ok(new { msg.Id, msg.SenderRole, msg.SenderName, msg.Body, msg.CreatedAt });
    }
}
