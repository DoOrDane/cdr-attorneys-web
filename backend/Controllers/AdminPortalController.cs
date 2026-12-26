using System.Security.Cryptography;
using CdrAttorneys.Api.Data;
using CdrAttorneys.Api.Filters;
using CdrAttorneys.Api.Models;
using CdrAttorneys.Api.Services;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CdrAttorneys.Api.Controllers;

[ApiController]
[Route("api/admin/portal")]
public class AdminPortalController(
    AppDbContext db,
    AuthService authService,
    VaultEncryptionService vault,
    ClamAvScannerService clamAv,
    EmailService emailService) : ControllerBase
{
    private const long MaxDocSizeBytes = 50 * 1024 * 1024;
    private readonly PasswordHasher<VaultShareLink> _shareHasher = new();
    private static readonly HashSet<string> AllowedDocExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".pdf", ".docx", ".doc", ".xlsx", ".xls", ".jpg", ".jpeg", ".png", ".webp", ".txt"
    };

    public record CreateClientRequest(
        string FullName,
        string? CompanyName,
        string Email,
        string? Phone,
        string? IdOrRegNumber,
        string? ClientType,
        string? NextcloudFolderUrl,
        bool SendEmail = false);

    public record UpdateClientRequest(
        string FullName,
        string? CompanyName,
        string? Phone,
        string? IdOrRegNumber,
        string? ClientType,
        bool IsActive,
        string? NextcloudFolderUrl);

    public record CreateMatterRequest(
        int ClientId,
        string Title,
        string? PracticeArea,
        string? Status,
        int ProgressPercent,
        string? LeadAttorney,
        string? Summary,
        string? NextMilestoneTitle,
        DateTime? NextMilestoneDate);

    public record UpdateMatterRequest(
        string Title,
        string? PracticeArea,
        string Status,
        int ProgressPercent,
        string? LeadAttorney,
        string? Summary,
        string? NextMilestoneTitle,
        DateTime? NextMilestoneDate);

    public record MilestoneRequest(
        string Title,
        string? Description,
        DateTime? EventDate,
        bool IsCompleted,
        bool IsClientVisible);

    public record UpdateFicaRequest(string Status, string? Notes);
    public record ToggleVisibilityRequest(bool IsClientVisible);
    public record CreateSignatureRequest(string Title, int? SourceDocumentId, string? SigningUrl, string? ExternalProvider);
    public record UpdateSignatureRequest(string Status, string? SigningUrl);
    public record CreateShareLinkRequest(string RecipientLabel, string Password, int ExpiresInHours = 72, int MaxDownloads = 5);
    public record PostMessageRequest(string Body);
    public record LedgerEntryRequest(string EntryType, string Description, decimal AmountZar, DateTime? EntryDate, string? Reference);

    private UserAuthContext? CurrentAuth => HttpContext.Items[RequirePermissionAttribute.AuthContextKey] as UserAuthContext;
    private string CurrentEmail => CurrentAuth?.User.Email ?? "admin";
    private string CurrentName => CurrentAuth?.User.FullName ?? "Chad De Rose";
    private string ClientIp => HttpContext.Connection.RemoteIpAddress?.ToString() ?? string.Empty;

    private async Task WriteAuditAsync(string action, string entityType, string entityId, string details)
    {
        db.PortalAuditLogs.Add(new PortalAuditLog
        {
            TimestampUtc = DateTime.UtcNow,
            ActorType = "Admin",
            ActorEmail = CurrentEmail,
            Action = action,
            EntityType = entityType,
            EntityId = entityId,
            Details = details,
            IpAddress = ClientIp
        });
        await db.SaveChangesAsync();
    }

    // ---- Clients ----
    [HttpGet("clients")]
    [RequirePermission(Permissions.PortalRead)]
    public async Task<IActionResult> ListClients()
    {
        var clients = await db.PortalClients
            .AsNoTracking()
            .OrderByDescending(c => c.CreatedAt)
            .Select(c => new
            {
                c.Id,
                c.FullName,
                c.CompanyName,
                c.Email,
                c.Phone,
                c.IdOrRegNumber,
                c.ClientType,
                c.MustChangePassword,
                c.IsActive,
                c.NextcloudFolderUrl,
                c.CreatedAt,
                c.LastLoginAt,
                c.CreatedByEmail,
                MatterCount = c.Matters.Count
            })
            .ToListAsync();

        return Ok(clients);
    }

    [HttpPost("clients")]
    [RequirePermission(Permissions.PortalCreate)]
    public async Task<IActionResult> CreateClient([FromBody] CreateClientRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.FullName) || string.IsNullOrWhiteSpace(request.Email))
            return BadRequest(new { message = "Full name and email are required." });

        var email = request.Email.Trim().ToLowerInvariant();
        if (await db.PortalClients.AnyAsync(c => c.Email == email))
            return Conflict(new { message = $"A portal client with email '{email}' already exists." });

        var tempPassword = AuthService.GenerateTemporaryPassword();
        var client = new PortalClient
        {
            FullName = request.FullName.Trim(),
            CompanyName = request.CompanyName?.Trim() ?? string.Empty,
            Email = email,
            Phone = request.Phone?.Trim() ?? string.Empty,
            IdOrRegNumber = request.IdOrRegNumber?.Trim() ?? string.Empty,
            ClientType = string.IsNullOrWhiteSpace(request.ClientType) ? "Individual" : request.ClientType.Trim(),
            NextcloudFolderUrl = request.NextcloudFolderUrl?.Trim() ?? string.Empty,
            MustChangePassword = true,
            IsActive = true,
            CreatedAt = DateTime.UtcNow,
            CreatedByEmail = CurrentEmail
        };
        client.PasswordHash = authService.HashClientPassword(client, tempPassword);

        db.PortalClients.Add(client);
        await db.SaveChangesAsync();

        var portalUrl = $"{Request.Scheme}://{Request.Host}/portal";
        var emailSent = false;
        if (request.SendEmail && emailService.IsConfigured)
        {
            var body = $"""
                Dear {client.FullName},

                Your encrypted client portal account with De Rose Attorneys Inc. is ready.

                Portal URL: {portalUrl}
                Email: {client.Email}
                Temporary Password: {tempPassword}

                For your security, you will be required to set a new private password on your first sign-in.

                Regards,
                De Rose Attorneys Inc.
                """;
            emailSent = await emailService.SendAsync(client.Email, "Your De Rose Attorneys Client Portal Credentials", body);
        }

        await WriteAuditAsync("CLIENT_CREATED", "PortalClient", client.Id.ToString(), $"Created client {client.Email} (emailSent={emailSent})");

        return Created($"/api/admin/portal/clients/{client.Id}", new
        {
            client = new
            {
                client.Id,
                client.FullName,
                client.CompanyName,
                client.Email,
                client.Phone,
                client.IdOrRegNumber,
                client.ClientType,
                client.MustChangePassword,
                client.IsActive,
                client.NextcloudFolderUrl,
                client.CreatedAt,
                client.LastLoginAt,
                MatterCount = 0
            },
            temporaryPassword = tempPassword,
            portalUrl,
            emailSent
        });
    }

    [HttpPut("clients/{id:int}")]
    [RequirePermission(Permissions.PortalUpdate)]
    public async Task<IActionResult> UpdateClient(int id, [FromBody] UpdateClientRequest request)
    {
        var client = await db.PortalClients.FindAsync(id);
        if (client is null) return NotFound(new { message = "Client not found." });

        client.FullName = request.FullName.Trim();
        client.CompanyName = request.CompanyName?.Trim() ?? string.Empty;
        client.Phone = request.Phone?.Trim() ?? string.Empty;
        client.IdOrRegNumber = request.IdOrRegNumber?.Trim() ?? string.Empty;
        if (!string.IsNullOrWhiteSpace(request.ClientType)) client.ClientType = request.ClientType.Trim();
        var wasActive = client.IsActive;
        client.IsActive = request.IsActive;
        if (wasActive && !client.IsActive) client.TokenVersion++;
        client.NextcloudFolderUrl = request.NextcloudFolderUrl?.Trim() ?? string.Empty;

        await db.SaveChangesAsync();
        await WriteAuditAsync("CLIENT_UPDATED", "PortalClient", client.Id.ToString(), $"Updated {client.Email} (active={client.IsActive})");

        return Ok(new
        {
            client.Id,
            client.FullName,
            client.CompanyName,
            client.Email,
            client.Phone,
            client.IdOrRegNumber,
            client.ClientType,
            client.MustChangePassword,
            client.IsActive,
            client.NextcloudFolderUrl,
            client.CreatedAt,
            client.LastLoginAt
        });
    }

    [HttpPost("clients/{id:int}/issue-credentials")]
    [RequirePermission(Permissions.PortalUpdate)]
    public async Task<IActionResult> IssueCredentials(int id)
    {
        var client = await db.PortalClients.FindAsync(id);
        if (client is null) return NotFound(new { message = "Client not found." });

        var tempPassword = AuthService.GenerateTemporaryPassword();
        client.PasswordHash = authService.HashClientPassword(client, tempPassword);
        client.MustChangePassword = true;
        client.IsActive = true;
        client.TokenVersion++;
        await db.SaveChangesAsync();

        var portalUrl = $"{Request.Scheme}://{Request.Host}/portal";
        await WriteAuditAsync("CREDENTIALS_ISSUED", "PortalClient", client.Id.ToString(), $"Issued new temporary credentials for {client.Email}");

        return Ok(new
        {
            clientId = client.Id,
            email = client.Email,
            fullName = client.FullName,
            temporaryPassword = tempPassword,
            portalUrl
        });
    }

    // ---- Matters ----
    [HttpGet("matters")]
    [RequirePermission(Permissions.PortalRead)]
    public async Task<IActionResult> ListMatters([FromQuery] int? clientId)
    {
        var query = db.LegalMatters
            .AsNoTracking()
            .Include(m => m.Client)
            .AsQueryable();

        if (clientId.HasValue) query = query.Where(m => m.ClientId == clientId.Value);

        var matters = await query
            .OrderByDescending(m => m.UpdatedAt)
            .Select(m => new
            {
                m.Id,
                m.ReferenceNumber,
                m.ClientId,
                ClientName = m.Client.FullName,
                ClientEmail = m.Client.Email,
                ClientCompany = m.Client.CompanyName,
                m.Title,
                m.PracticeArea,
                m.Status,
                m.ProgressPercent,
                m.LeadAttorney,
                m.Summary,
                m.NextMilestoneTitle,
                m.NextMilestoneDate,
                m.CreatedAt,
                m.UpdatedAt,
                DocumentCount = m.Documents.Count,
                PendingFicaCount = m.FicaItems.Count(f => f.Status != "Verified"),
                PendingSignatureCount = m.Signatures.Count(s => s.Status == "Pending" || s.Status == "Viewed")
            })
            .ToListAsync();

        return Ok(matters);
    }

    [HttpGet("matters/{id:int}")]
    [RequirePermission(Permissions.PortalRead)]
    public async Task<IActionResult> GetMatter(int id)
    {
        var matter = await db.LegalMatters
            .AsNoTracking()
            .Include(m => m.Client)
            .Include(m => m.Milestones)
            .Include(m => m.FicaItems)
            .Include(m => m.Documents)
            .Include(m => m.Signatures)
            .Include(m => m.Messages)
            .Include(m => m.LedgerEntries)
            .FirstOrDefaultAsync(m => m.Id == id);

        if (matter is null) return NotFound(new { message = "Matter not found." });

        return Ok(MapMatterDetail(matter));
    }

    [HttpPost("matters")]
    [RequirePermission(Permissions.PortalCreate)]
    public async Task<IActionResult> CreateMatter([FromBody] CreateMatterRequest request)
    {
        var client = await db.PortalClients.FindAsync(request.ClientId);
        if (client is null) return BadRequest(new { message = "Selected client does not exist." });
        if (string.IsNullOrWhiteSpace(request.Title))
            return BadRequest(new { message = "Matter title is required." });

        var count = await db.LegalMatters.CountAsync();
        var refNo = $"DR-{DateTime.UtcNow:yyyy}-{count + 1:D4}";
        while (await db.LegalMatters.AnyAsync(m => m.ReferenceNumber == refNo))
        {
            count++;
            refNo = $"DR-{DateTime.UtcNow:yyyy}-{count + 1:D4}";
        }

        var matter = new LegalMatter
        {
            ReferenceNumber = refNo,
            ClientId = client.Id,
            Title = request.Title.Trim(),
            PracticeArea = request.PracticeArea?.Trim() ?? "Corporate & Commercial Law",
            Status = string.IsNullOrWhiteSpace(request.Status) ? "Onboarding & FICA" : request.Status.Trim(),
            ProgressPercent = Math.Clamp(request.ProgressPercent, 0, 100),
            LeadAttorney = string.IsNullOrWhiteSpace(request.LeadAttorney) ? "Chad De Rose" : request.LeadAttorney.Trim(),
            Summary = request.Summary?.Trim() ?? string.Empty,
            NextMilestoneTitle = request.NextMilestoneTitle?.Trim() ?? "Complete FICA verification & sign mandate",
            NextMilestoneDate = request.NextMilestoneDate ?? DateTime.UtcNow.AddDays(7),
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        matter.Milestones.Add(new MatterMilestone
        {
            Title = "Matter Opened — Intake & FICA Verification",
            Description = "Encrypted client vault created and onboarding FICA requirements issued.",
            EventDate = DateTime.UtcNow,
            IsCompleted = true,
            IsClientVisible = true,
            CreatedByEmail = CurrentEmail
        });

        foreach (var reqName in new[]
        {
            "Certified Copy of SA ID / Passport",
            "Proof of Residential Address (< 3 months)",
            "Company CIPC Registration / CoR14.3 (if corporate)",
            "Signed Mandate & Fee Agreement"
        })
        {
            matter.FicaItems.Add(new MatterFicaItem
            {
                RequirementName = reqName,
                Status = "Pending",
                UpdatedAt = DateTime.UtcNow
            });
        }

        db.LegalMatters.Add(matter);
        await db.SaveChangesAsync();
        await WriteAuditAsync("MATTER_CREATED", "LegalMatter", matter.Id.ToString(), $"Opened {matter.ReferenceNumber} for {client.Email}");

        matter.Client = client;
        return Created($"/api/admin/portal/matters/{matter.Id}", MapMatterDetail(matter));
    }

    [HttpPut("matters/{id:int}")]
    [RequirePermission(Permissions.PortalUpdate)]
    public async Task<IActionResult> UpdateMatter(int id, [FromBody] UpdateMatterRequest request)
    {
        var matter = await db.LegalMatters.FindAsync(id);
        if (matter is null) return NotFound(new { message = "Matter not found." });

        matter.Title = request.Title.Trim();
        if (!string.IsNullOrWhiteSpace(request.PracticeArea)) matter.PracticeArea = request.PracticeArea.Trim();
        matter.Status = request.Status.Trim();
        matter.ProgressPercent = Math.Clamp(request.ProgressPercent, 0, 100);
        if (!string.IsNullOrWhiteSpace(request.LeadAttorney)) matter.LeadAttorney = request.LeadAttorney.Trim();
        matter.Summary = request.Summary?.Trim() ?? string.Empty;
        matter.NextMilestoneTitle = request.NextMilestoneTitle?.Trim() ?? string.Empty;
        matter.NextMilestoneDate = request.NextMilestoneDate;
        matter.UpdatedAt = DateTime.UtcNow;

        await db.SaveChangesAsync();
        await WriteAuditAsync("MATTER_UPDATED", "LegalMatter", matter.Id.ToString(), $"Updated {matter.ReferenceNumber}: {matter.Status} ({matter.ProgressPercent}%)");

        return Ok(new { matter.Id, matter.ReferenceNumber, matter.Status, matter.ProgressPercent, matter.UpdatedAt });
    }

    // ---- Milestones ----
    [HttpPost("matters/{id:int}/milestones")]
    [RequirePermission(Permissions.PortalUpdate)]
    public async Task<IActionResult> AddMilestone(int id, [FromBody] MilestoneRequest request)
    {
        var matter = await db.LegalMatters.FindAsync(id);
        if (matter is null) return NotFound(new { message = "Matter not found." });

        var ms = new MatterMilestone
        {
            MatterId = id,
            Title = request.Title.Trim(),
            Description = request.Description?.Trim() ?? string.Empty,
            EventDate = request.EventDate ?? DateTime.UtcNow,
            IsCompleted = request.IsCompleted,
            IsClientVisible = request.IsClientVisible,
            CreatedByEmail = CurrentEmail,
            CreatedAt = DateTime.UtcNow
        };
        matter.UpdatedAt = DateTime.UtcNow;
        db.MatterMilestones.Add(ms);
        await db.SaveChangesAsync();
        await WriteAuditAsync("MILESTONE_ADDED", "MatterMilestone", ms.Id.ToString(), $"{matter.ReferenceNumber}: {ms.Title} (clientVisible={ms.IsClientVisible})");

        return Ok(new { ms.Id, ms.Title, ms.Description, ms.EventDate, ms.IsCompleted, ms.IsClientVisible, ms.CreatedByEmail, ms.CreatedAt });
    }

    [HttpPut("milestones/{milestoneId:int}")]
    [RequirePermission(Permissions.PortalUpdate)]
    public async Task<IActionResult> UpdateMilestone(int milestoneId, [FromBody] MilestoneRequest request)
    {
        var ms = await db.MatterMilestones.FindAsync(milestoneId);
        if (ms is null) return NotFound(new { message = "Milestone not found." });

        ms.Title = request.Title.Trim();
        ms.Description = request.Description?.Trim() ?? string.Empty;
        if (request.EventDate.HasValue) ms.EventDate = request.EventDate.Value;
        ms.IsCompleted = request.IsCompleted;
        ms.IsClientVisible = request.IsClientVisible;

        await db.SaveChangesAsync();
        return Ok(new { ms.Id, ms.Title, ms.Description, ms.EventDate, ms.IsCompleted, ms.IsClientVisible });
    }

    [HttpDelete("milestones/{milestoneId:int}")]
    [RequirePermission(Permissions.PortalDelete)]
    public async Task<IActionResult> DeleteMilestone(int milestoneId)
    {
        var ms = await db.MatterMilestones.FindAsync(milestoneId);
        if (ms is null) return NotFound(new { message = "Milestone not found." });
        db.MatterMilestones.Remove(ms);
        await db.SaveChangesAsync();
        return NoContent();
    }

    // ---- FICA ----
    [HttpPut("fica/{ficaId:int}")]
    [RequirePermission(Permissions.PortalUpdate)]
    public async Task<IActionResult> UpdateFica(int ficaId, [FromBody] UpdateFicaRequest request)
    {
        var item = await db.MatterFicaItems.FindAsync(ficaId);
        if (item is null) return NotFound(new { message = "FICA item not found." });

        item.Status = request.Status.Trim();
        item.Notes = request.Notes?.Trim() ?? string.Empty;
        item.UpdatedAt = DateTime.UtcNow;

        await db.SaveChangesAsync();
        await WriteAuditAsync("FICA_UPDATED", "MatterFicaItem", item.Id.ToString(), $"{item.RequirementName} -> {item.Status}");
        return Ok(new { item.Id, item.RequirementName, item.Status, item.Notes, item.LinkedDocumentId, item.UpdatedAt });
    }

    // ---- Encrypted Vault Documents ----
    [HttpPost("matters/{id:int}/documents")]
    [RequirePermission(Permissions.PortalUpdate)]
    [RequestSizeLimit(MaxDocSizeBytes)]
    public async Task<IActionResult> UploadDocument(
        int id,
        IFormFile? file,
        [FromForm] string? category,
        [FromForm] string? folder,
        [FromForm] bool isClientVisible = true)
    {
        var matter = await db.LegalMatters.FindAsync(id);
        if (matter is null) return NotFound(new { message = "Matter not found." });
        if (file is null || file.Length == 0) return BadRequest(new { message = "Please select a file." });
        if (file.Length > MaxDocSizeBytes) return BadRequest(new { message = "File must be 50 MB or smaller." });

        var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (!AllowedDocExtensions.Contains(ext))
            return BadRequest(new { message = "Allowed types: PDF, DOCX, DOC, XLSX, XLS, JPG, PNG, WebP, TXT." });

        await using var ms = new MemoryStream();
        await file.CopyToAsync(ms);
        var rawBytes = ms.ToArray();

        if (!FileValidationHelper.HasValidMagicBytes(rawBytes.AsSpan(0, Math.Min(16, rawBytes.Length)), ext))
            return BadRequest(new { message = "File contents do not match the declared file type." });

        var scan = await clamAv.ScanAsync(rawBytes);
        if (scan.ScannerUnavailable)
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { message = scan.ThreatName });
        if (!scan.IsClean)
        {
            await WriteAuditAsync("MALWARE_UPLOAD_BLOCKED", "EncryptedDocument", id.ToString(), $"Blocked {file.FileName}: {scan.ThreatName}");
            return BadRequest(new { message = $"Upload blocked by malware scanner ({scan.ThreatName})." });
        }

        ms.Position = 0;
        var encrypted = await vault.EncryptAndSaveAsync(ms);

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
            Category = string.IsNullOrWhiteSpace(category) ? "General" : category.Trim(),
            Folder = string.IsNullOrWhiteSpace(folder) ? "General" : folder.Trim(),
            IsClientVisible = isClientVisible,
            UploadedByRole = "Attorney",
            UploadedByName = CurrentName,
            UploadedAt = DateTime.UtcNow
        };
        matter.UpdatedAt = DateTime.UtcNow;
        db.EncryptedDocuments.Add(doc);
        await db.SaveChangesAsync();
        await WriteAuditAsync("DOCUMENT_UPLOADED", "EncryptedDocument", doc.Id.ToString(), $"{matter.ReferenceNumber}: {doc.OriginalFileName} [{doc.Folder}] (AES-256-GCM, sha256={doc.Sha256Hash[..12]}...)");

        return Ok(new
        {
            doc.Id,
            doc.OriginalFileName,
            doc.ContentType,
            doc.SizeBytes,
            doc.Sha256Hash,
            doc.Category,
            doc.Folder,
            doc.IsClientVisible,
            doc.UploadedByRole,
            doc.UploadedByName,
            doc.UploadedAt
        });
    }

    [HttpPut("documents/{docId:int}/visibility")]
    [RequirePermission(Permissions.PortalUpdate)]
    public async Task<IActionResult> ToggleDocumentVisibility(int docId, [FromBody] ToggleVisibilityRequest request)
    {
        var doc = await db.EncryptedDocuments.FindAsync(docId);
        if (doc is null) return NotFound(new { message = "Document not found." });
        doc.IsClientVisible = request.IsClientVisible;
        await db.SaveChangesAsync();
        await WriteAuditAsync("DOCUMENT_VISIBILITY_CHANGED", "EncryptedDocument", doc.Id.ToString(), $"{doc.OriginalFileName} clientVisible={doc.IsClientVisible}");
        return Ok(new { doc.Id, doc.IsClientVisible });
    }

    [HttpGet("documents/{docId:int}/download")]
    [RequirePermission(Permissions.PortalRead)]
    public async Task<IActionResult> DownloadDocument(int docId)
    {
        var doc = await db.EncryptedDocuments.FindAsync(docId);
        if (doc is null) return NotFound(new { message = "Document not found." });

        var bytes = await vault.DecryptAsync(doc.StoredFileName, doc.EncryptionNonceBase64, doc.EncryptionTagBase64, doc.Sha256Hash);
        await WriteAuditAsync("DOCUMENT_DOWNLOADED", "EncryptedDocument", doc.Id.ToString(), $"Decrypted & downloaded {doc.OriginalFileName}");

        Response.Headers.CacheControl = "no-store";
        return File(bytes, doc.ContentType, doc.OriginalFileName);
    }

    [HttpDelete("documents/{docId:int}")]
    [RequirePermission(Permissions.PortalDelete)]
    public async Task<IActionResult> DeleteDocument(int docId)
    {
        var doc = await db.EncryptedDocuments.FindAsync(docId);
        if (doc is null) return NotFound(new { message = "Document not found." });

        vault.Delete(doc.StoredFileName);
        db.EncryptedDocuments.Remove(doc);
        await db.SaveChangesAsync();
        await WriteAuditAsync("DOCUMENT_DELETED", "EncryptedDocument", docId.ToString(), $"Deleted {doc.OriginalFileName}");
        return NoContent();
    }

    // ---- External Share Links ----
    [HttpGet("matters/{id:int}/share-links")]
    [RequirePermission(Permissions.PortalRead)]
    public async Task<IActionResult> ListShareLinks(int id)
    {
        var links = await db.VaultShareLinks
            .AsNoTracking()
            .Include(l => l.Document)
            .Where(l => l.Document.MatterId == id)
            .OrderByDescending(l => l.CreatedAtUtc)
            .Select(l => new
            {
                l.Id,
                l.DocumentId,
                FileName = l.Document.OriginalFileName,
                l.Token,
                ShareUrl = $"/shared/{l.Token}",
                l.RecipientLabel,
                l.ExpiresAtUtc,
                l.MaxDownloads,
                l.DownloadCount,
                l.IsRevoked,
                l.CreatedAtUtc
            })
            .ToListAsync();
        return Ok(links);
    }

    [HttpPost("documents/{docId:int}/share-links")]
    [RequirePermission(Permissions.PortalUpdate)]
    public async Task<IActionResult> CreateShareLink(int docId, [FromBody] CreateShareLinkRequest request)
    {
        var doc = await db.EncryptedDocuments.FindAsync(docId);
        if (doc is null) return NotFound(new { message = "Document not found." });
        if (string.IsNullOrWhiteSpace(request.Password) || request.Password.Length < 8)
            return BadRequest(new { message = "Share password must be at least 8 characters." });

        var tokenBytes = RandomNumberGenerator.GetBytes(24);
        var token = Convert.ToBase64String(tokenBytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
        var link = new VaultShareLink
        {
            DocumentId = docId,
            Token = token,
            RecipientLabel = string.IsNullOrWhiteSpace(request.RecipientLabel) ? "External Recipient" : request.RecipientLabel.Trim(),
            ExpiresAtUtc = DateTime.UtcNow.AddHours(Math.Clamp(request.ExpiresInHours, 1, 720)),
            MaxDownloads = Math.Clamp(request.MaxDownloads, 1, 50),
            CreatedByEmail = CurrentEmail,
            CreatedAtUtc = DateTime.UtcNow
        };
        link.PasswordHash = _shareHasher.HashPassword(link, request.Password);

        db.VaultShareLinks.Add(link);
        await db.SaveChangesAsync();
        await WriteAuditAsync("SHARE_LINK_CREATED", "VaultShareLink", link.Id.ToString(), $"Shared {doc.OriginalFileName} with {link.RecipientLabel} (expires {link.ExpiresAtUtc:u})");

        var shareUrl = $"{Request.Scheme}://{Request.Host}/shared/{link.Token}";
        return Ok(new
        {
            link.Id,
            link.DocumentId,
            link.Token,
            shareUrl,
            link.RecipientLabel,
            link.ExpiresAtUtc,
            link.MaxDownloads
        });
    }

    [HttpDelete("share-links/{linkId:int}")]
    [RequirePermission(Permissions.PortalUpdate)]
    public async Task<IActionResult> RevokeShareLink(int linkId)
    {
        var link = await db.VaultShareLinks.FindAsync(linkId);
        if (link is null) return NotFound(new { message = "Share link not found." });
        link.IsRevoked = true;
        await db.SaveChangesAsync();
        await WriteAuditAsync("SHARE_LINK_REVOKED", "VaultShareLink", linkId.ToString(), $"Revoked external link for {link.RecipientLabel}");
        return NoContent();
    }

    // ---- E-Signatures (Native Groundwork E-Sign / ECTA) ----
    [HttpPost("matters/{id:int}/signatures")]
    [RequirePermission(Permissions.PortalUpdate)]
    public async Task<IActionResult> AddSignatureRequest(int id, [FromBody] CreateSignatureRequest request)
    {
        var matter = await db.LegalMatters.FindAsync(id);
        if (matter is null) return NotFound(new { message = "Matter not found." });
        if (string.IsNullOrWhiteSpace(request.Title)) return BadRequest(new { message = "Title is required." });

        EncryptedDocument? sourceDoc = null;
        if (request.SourceDocumentId.HasValue)
        {
            sourceDoc = await db.EncryptedDocuments.FirstOrDefaultAsync(d => d.Id == request.SourceDocumentId.Value && d.MatterId == id);
            if (sourceDoc is null) return BadRequest(new { message = "Selected source PDF was not found in this matter." });
            if (!sourceDoc.OriginalFileName.EndsWith(".pdf", StringComparison.OrdinalIgnoreCase))
                return BadRequest(new { message = "Only PDF documents can be sent for native e-signature." });
            sourceDoc.IsClientVisible = true;
        }

        var sig = new SignatureRequest
        {
            MatterId = id,
            Title = request.Title.Trim(),
            Status = "Pending",
            SourceDocumentId = sourceDoc?.Id,
            SigningUrl = request.SigningUrl?.Trim() ?? string.Empty,
            ExternalProvider = "Groundwork E-Sign (ECTA)",
            RequestedByEmail = CurrentEmail,
            RequestedAt = DateTime.UtcNow
        };
        matter.UpdatedAt = DateTime.UtcNow;
        db.SignatureRequests.Add(sig);
        await db.SaveChangesAsync();
        await WriteAuditAsync("SIGNATURE_REQUESTED", "SignatureRequest", sig.Id.ToString(), $"{matter.ReferenceNumber}: {sig.Title} (sourceDocId={sig.SourceDocumentId})");
        return Ok(new { sig.Id, sig.Title, sig.Status, sig.SourceDocumentId, sig.SignedDocumentId, sig.VerificationCode, sig.ExternalProvider, sig.RequestedByEmail, sig.RequestedAt, sig.SignedAt });
    }

    [HttpPut("signatures/{sigId:int}")]
    [RequirePermission(Permissions.PortalUpdate)]
    public async Task<IActionResult> UpdateSignature(int sigId, [FromBody] UpdateSignatureRequest request)
    {
        var sig = await db.SignatureRequests.FindAsync(sigId);
        if (sig is null) return NotFound(new { message = "Signature request not found." });

        sig.Status = request.Status.Trim();
        if (!string.IsNullOrWhiteSpace(request.SigningUrl)) sig.SigningUrl = request.SigningUrl.Trim();
        if (sig.Status.Equals("Signed", StringComparison.OrdinalIgnoreCase) && !sig.SignedAt.HasValue)
        {
            sig.SignedAt = DateTime.UtcNow;
        }
        await db.SaveChangesAsync();
        await WriteAuditAsync("SIGNATURE_UPDATED", "SignatureRequest", sig.Id.ToString(), $"{sig.Title} -> {sig.Status}");
        return Ok(new { sig.Id, sig.Title, sig.Status, sig.SigningUrl, sig.SignedAt });
    }

    // ---- Messages ----
    [HttpPost("matters/{id:int}/messages")]
    [RequirePermission(Permissions.PortalUpdate)]
    public async Task<IActionResult> PostMessage(int id, [FromBody] PostMessageRequest request)
    {
        var matter = await db.LegalMatters.FindAsync(id);
        if (matter is null) return NotFound(new { message = "Matter not found." });
        if (string.IsNullOrWhiteSpace(request.Body)) return BadRequest(new { message = "Message body cannot be empty." });

        var msg = new MatterMessage
        {
            MatterId = id,
            SenderRole = "Attorney",
            SenderName = CurrentName,
            Body = request.Body.Trim(),
            CreatedAt = DateTime.UtcNow
        };
        matter.UpdatedAt = DateTime.UtcNow;
        db.MatterMessages.Add(msg);
        await db.SaveChangesAsync();
        await WriteAuditAsync("ATTORNEY_MESSAGE_SENT", "MatterMessage", msg.Id.ToString(), $"Message on {matter.ReferenceNumber}");
        return Ok(new { msg.Id, msg.SenderRole, msg.SenderName, msg.Body, msg.CreatedAt });
    }

    // ---- Ledger ----
    [HttpPost("matters/{id:int}/ledger")]
    [RequirePermission(Permissions.PortalUpdate)]
    public async Task<IActionResult> AddLedgerEntry(int id, [FromBody] LedgerEntryRequest request)
    {
        var matter = await db.LegalMatters.FindAsync(id);
        if (matter is null) return NotFound(new { message = "Matter not found." });

        var entry = new MatterLedgerEntry
        {
            MatterId = id,
            EntryType = request.EntryType.Trim(),
            Description = request.Description.Trim(),
            AmountZar = request.AmountZar,
            EntryDate = request.EntryDate ?? DateTime.UtcNow,
            Reference = request.Reference?.Trim() ?? string.Empty,
            CreatedAt = DateTime.UtcNow
        };
        matter.UpdatedAt = DateTime.UtcNow;
        db.MatterLedgerEntries.Add(entry);
        await db.SaveChangesAsync();
        await WriteAuditAsync("LEDGER_ENTRY_ADDED", "MatterLedgerEntry", entry.Id.ToString(), $"{matter.ReferenceNumber}: {entry.EntryType} R{entry.AmountZar:F2}");
        return Ok(new { entry.Id, entry.EntryType, entry.Description, entry.AmountZar, entry.EntryDate, entry.Reference, entry.CreatedAt });
    }

    [HttpDelete("ledger/{entryId:int}")]
    [RequirePermission(Permissions.PortalDelete)]
    public async Task<IActionResult> DeleteLedgerEntry(int entryId)
    {
        var entry = await db.MatterLedgerEntries.FindAsync(entryId);
        if (entry is null) return NotFound(new { message = "Ledger entry not found." });
        db.MatterLedgerEntries.Remove(entry);
        await db.SaveChangesAsync();
        return NoContent();
    }

    // ---- Audit Logs ----
    [HttpGet("audit-logs")]
    [RequirePermission(Permissions.PortalRead)]
    public async Task<IActionResult> GetAuditLogs()
    {
        var logs = await db.PortalAuditLogs
            .AsNoTracking()
            .OrderByDescending(l => l.TimestampUtc)
            .Take(100)
            .ToListAsync();
        return Ok(logs);
    }

    private static object MapMatterDetail(LegalMatter matter)
    {
        var deposited = matter.LedgerEntries
            .Where(e => e.EntryType is "RetainerDeposit" or "Payment")
            .Sum(e => e.AmountZar);
        var billed = matter.LedgerEntries
            .Where(e => e.EntryType is "FeeBilled" or "Disbursement")
            .Sum(e => e.AmountZar);

        return new
        {
            matter.Id,
            matter.ReferenceNumber,
            matter.ClientId,
            Client = new
            {
                matter.Client.Id,
                matter.Client.FullName,
                matter.Client.CompanyName,
                matter.Client.Email,
                matter.Client.Phone,
                matter.Client.NextcloudFolderUrl
            },
            matter.Title,
            matter.PracticeArea,
            matter.Status,
            matter.ProgressPercent,
            matter.LeadAttorney,
            matter.Summary,
            matter.NextMilestoneTitle,
            matter.NextMilestoneDate,
            matter.CreatedAt,
            matter.UpdatedAt,
            Milestones = matter.Milestones
                .OrderByDescending(x => x.EventDate)
                .Select(x => new { x.Id, x.Title, x.Description, x.EventDate, x.IsCompleted, x.IsClientVisible, x.CreatedByEmail, x.CreatedAt }),
            FicaItems = matter.FicaItems
                .OrderBy(x => x.Id)
                .Select(x => new { x.Id, x.RequirementName, x.Status, x.Notes, x.LinkedDocumentId, x.UpdatedAt }),
            Documents = matter.Documents
                .OrderByDescending(x => x.UploadedAt)
                .Select(x => new { x.Id, x.OriginalFileName, x.ContentType, x.SizeBytes, x.Sha256Hash, x.Category, x.Folder, x.IsClientVisible, x.UploadedByRole, x.UploadedByName, x.UploadedAt }),
            Signatures = matter.Signatures
                .OrderByDescending(x => x.RequestedAt)
                .Select(x => new { x.Id, x.Title, x.Status, x.SigningUrl, x.ExternalProvider, x.SourceDocumentId, x.SignedDocumentId, x.VerificationCode, x.SignerIp, x.RequestedByEmail, x.RequestedAt, x.SignedAt }),
            Messages = matter.Messages
                .OrderBy(x => x.CreatedAt)
                .Select(x => new { x.Id, x.SenderRole, x.SenderName, x.Body, x.CreatedAt }),
            LedgerEntries = matter.LedgerEntries
                .OrderByDescending(x => x.EntryDate)
                .Select(x => new { x.Id, x.EntryType, x.Description, x.AmountZar, x.EntryDate, x.Reference, x.CreatedAt }),
            BillingSummary = new
            {
                RetainerDepositedZar = deposited,
                BilledToDateZar = billed,
                TrustBalanceZar = deposited - billed
            }
        };
    }
}
