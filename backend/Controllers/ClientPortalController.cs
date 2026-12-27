using CdrAttorneys.Api.Data;
using CdrAttorneys.Api.Models;
using CdrAttorneys.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace CdrAttorneys.Api.Controllers;

[ApiController]
[Route("api/portal")]
public class ClientPortalController(
    AppDbContext db,
    AuthService authService,
    AuthLockoutService lockoutService,
    VaultEncryptionService vault,
    ClamAvScannerService clamAv,
    PdfSigningService pdfSigner,
    IConfiguration config) : ControllerBase
{
    private const long MaxDocSizeBytes = 50 * 1024 * 1024;
    private static readonly HashSet<string> AllowedDocExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".pdf", ".docx", ".doc", ".xlsx", ".xls", ".jpg", ".jpeg", ".png", ".webp", ".txt"
    };

    public record LoginRequest(string Email, string Password, string? TotpCode = null);
    public record ChangePasswordRequest(string CurrentPassword, string NewPassword);
    public record VerifyTotpRequest(string Code);
    public record DisableTotpRequest(string Password, string Code);
    public record SignDocumentRequest(bool ConsentAccepted, string SignatureImageBase64);
    public record PostMessageRequest(string Body);

    private string ClientIp =>
        Request.Headers["CF-Connecting-IP"].FirstOrDefault()
        ?? HttpContext.Connection.RemoteIpAddress?.ToString()
        ?? string.Empty;

    private async Task<PortalClient?> GetAuthenticatedClientAsync()
    {
        var header = Request.Headers.Authorization.FirstOrDefault();
        if (string.IsNullOrWhiteSpace(header) || !header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
            return null;

        var token = header["Bearer ".Length..].Trim();
        var payload = authService.ValidateClientToken(token);
        if (payload is null) return null;

        var client = await db.PortalClients.FirstOrDefaultAsync(c => c.Id == payload.ClientId && c.IsActive);
        if (client is null || client.TokenVersion != payload.Tv) return null;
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
            isStaging = config.GetValue<bool>("Staging:NoIndex"),
            maxUploadMb = 50,
            encryptionAlgorithm = "AES-256-GCM",
            malwareScanningEnabled = clamAv.IsEnabled
        });
    }

    [HttpPost("auth/login")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> Login([FromBody] LoginRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Password))
            return BadRequest(new { message = "Email and password are required." });

        var email = request.Email.Trim().ToLowerInvariant();
        var lockKey = $"client:{email}";
        if (lockoutService.IsLockedOut(lockKey))
        {
            await WriteAuditAsync(email, "BRUTE_FORCE_LOCKED", "PortalClient", "0", "Blocked login attempt during active lockout");
            return Unauthorized(new { message = "Invalid email or password." });
        }

        var client = await db.PortalClients.FirstOrDefaultAsync(c => c.Email == email);
        if (client is null || !client.IsActive || !authService.VerifyClientPassword(client, request.Password))
        {
            var triggered = lockoutService.RecordFailure(lockKey);
            await WriteAuditAsync(email, triggered ? "BRUTE_FORCE_LOCKOUT" : "CLIENT_LOGIN_FAILED", "PortalClient", client?.Id.ToString() ?? "0", "Invalid credentials or suspended account");
            return Unauthorized(new { message = "Invalid email or password." });
        }

        if (client.TotpEnabled && !string.IsNullOrWhiteSpace(client.TotpSecretEncrypted))
        {
            if (string.IsNullOrWhiteSpace(request.TotpCode))
            {
                return Ok(new { requiresTwoFactor = true });
            }
            var secret = vault.DecryptString(client.TotpSecretEncrypted);
            if (!TotpService.VerifyCode(secret, request.TotpCode))
            {
                var triggered = lockoutService.RecordFailure(lockKey);
                await WriteAuditAsync(email, triggered ? "BRUTE_FORCE_LOCKOUT" : "CLIENT_2FA_FAILED", "PortalClient", client.Id.ToString(), "Invalid TOTP code");
                return Unauthorized(new { message = "Invalid authenticator code." });
            }
        }

        lockoutService.RecordSuccess(lockKey);
        client.LastLoginAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        await WriteAuditAsync(client.Email, "CLIENT_LOGIN", "PortalClient", client.Id.ToString(), "Signed in to unified client portal");

        var token = authService.CreateClientToken(client);
        return Ok(new
        {
            requiresTwoFactor = false,
            token,
            client = ToClientDto(client)
        });
    }

    [HttpPost("auth/change-password")]
    [EnableRateLimiting("auth")]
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
        client.TokenVersion++;
        await db.SaveChangesAsync();
        await WriteAuditAsync(client.Email, "CLIENT_PASSWORD_CHANGED", "PortalClient", client.Id.ToString(), "Client replaced password; prior tokens revoked");

        var newToken = authService.CreateClientToken(client);
        return Ok(new { message = "Password updated successfully.", mustChangePassword = false, token = newToken });
    }

    [HttpPost("auth/2fa/setup")]
    public async Task<IActionResult> SetupTwoFactor()
    {
        var client = await GetAuthenticatedClientAsync();
        if (client is null) return Unauthorized(new { message = "Please sign in." });

        var secret = TotpService.GenerateSecretBase32();
        client.TotpSecretEncrypted = vault.EncryptString(secret);
        client.TotpEnabled = false;
        await db.SaveChangesAsync();

        var otpauthUri = TotpService.BuildOtpAuthUri(client.Email, secret);
        await WriteAuditAsync(client.Email, "CLIENT_2FA_SETUP_INITIATED", "PortalClient", client.Id.ToString(), "Generated TOTP secret");
        return Ok(new { secret, otpauthUri });
    }

    [HttpPost("auth/2fa/verify")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> VerifyTwoFactor([FromBody] VerifyTotpRequest request)
    {
        var client = await GetAuthenticatedClientAsync();
        if (client is null) return Unauthorized(new { message = "Please sign in." });
        if (string.IsNullOrWhiteSpace(client.TotpSecretEncrypted))
            return BadRequest(new { message = "Start 2FA setup first." });

        var secret = vault.DecryptString(client.TotpSecretEncrypted);
        if (!TotpService.VerifyCode(secret, request.Code))
            return BadRequest(new { message = "Invalid 6-digit authenticator code." });

        client.TotpEnabled = true;
        await db.SaveChangesAsync();
        await WriteAuditAsync(client.Email, "CLIENT_2FA_ENABLED", "PortalClient", client.Id.ToString(), "Enabled TOTP two-factor authentication");
        return Ok(new { totpEnabled = true, message = "Two-factor authentication is now enabled." });
    }

    [HttpPost("auth/2fa/disable")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> DisableTwoFactor([FromBody] DisableTotpRequest request)
    {
        var client = await GetAuthenticatedClientAsync();
        if (client is null) return Unauthorized(new { message = "Please sign in." });
        if (!authService.VerifyClientPassword(client, request.Password))
            return BadRequest(new { message = "Password is incorrect." });

        if (client.TotpEnabled && !string.IsNullOrWhiteSpace(client.TotpSecretEncrypted))
        {
            var secret = vault.DecryptString(client.TotpSecretEncrypted);
            if (!TotpService.VerifyCode(secret, request.Code))
                return BadRequest(new { message = "Invalid authenticator code." });
        }

        client.TotpEnabled = false;
        client.TotpSecretEncrypted = string.Empty;
        await db.SaveChangesAsync();
        await WriteAuditAsync(client.Email, "CLIENT_2FA_DISABLED", "PortalClient", client.Id.ToString(), "Disabled TOTP two-factor authentication");
        return Ok(new { totpEnabled = false, message = "Two-factor authentication disabled." });
    }

    [HttpGet("me")]
    public async Task<IActionResult> GetDashboard()
    {
        var client = await GetAuthenticatedClientAsync();
        if (client is null) return Unauthorized(new { message = "Please sign in to access your portal." });

        var now = DateTime.UtcNow;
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
                m.DataPurgedAtUtc,
                PendingFicaCount = m.FicaItems.Count(f => f.Status == "Pending" || f.Status == "ActionRequired"),
                PendingSignatureCount = m.Signatures.Count(s => s.Status == "Pending" || s.Status == "Viewed"),
                VisibleDocumentCount = m.Documents.Count(d => d.IsClientVisible)
            })
            .ToListAsync();

        var activeMatterIds = matters.Where(m => m.DataPurgedAtUtc == null).Select(m => m.Id).ToList();
        var matterLookup = matters.ToDictionary(m => m.Id);

        var outstandingFica = await db.MatterFicaItems
            .AsNoTracking()
            .Where(f => activeMatterIds.Contains(f.MatterId) && (f.Status == "ActionRequired" || f.Status == "Pending"))
            .ToListAsync();

        var pendingSigs = await db.SignatureRequests
            .AsNoTracking()
            .Where(s => activeMatterIds.Contains(s.MatterId) && (s.Status == "Pending" || s.Status == "Viewed"))
            .ToListAsync();

        var actionItems = new List<object>();
        foreach (var f in outstandingFica.Where(x => x.Status == "ActionRequired"))
        {
            var m = matterLookup[f.MatterId];
            actionItems.Add(new
            {
                kind = "fica",
                matterId = m.Id,
                matterReference = m.ReferenceNumber,
                matterTitle = m.Title,
                itemId = f.Id,
                title = f.RequirementName,
                status = f.Status,
                notes = f.Notes,
                priority = 1
            });
        }
        foreach (var s in pendingSigs)
        {
            var m = matterLookup[s.MatterId];
            actionItems.Add(new
            {
                kind = "signature",
                matterId = m.Id,
                matterReference = m.ReferenceNumber,
                matterTitle = m.Title,
                itemId = s.Id,
                title = s.Title,
                status = s.Status,
                notes = s.SourceDocumentId.HasValue ? "Ready to review & sign inside your portal" : "Awaiting document attachment from attorney",
                priority = 2
            });
        }
        foreach (var f in outstandingFica.Where(x => x.Status == "Pending"))
        {
            var m = matterLookup[f.MatterId];
            actionItems.Add(new
            {
                kind = "fica",
                matterId = m.Id,
                matterReference = m.ReferenceNumber,
                matterTitle = m.Title,
                itemId = f.Id,
                title = f.RequirementName,
                status = f.Status,
                notes = f.Notes,
                priority = 3
            });
        }

        return Ok(new
        {
            client = ToClientDto(client),
            summary = new
            {
                activeMatters = matters.Count,
                pendingFica = matters.Sum(m => m.PendingFicaCount),
                pendingSignatures = matters.Sum(m => m.PendingSignatureCount),
                totalDocuments = matters.Sum(m => m.VisibleDocumentCount)
            },
            actionItems,
            matters
        });
    }

    [HttpGet("matters/{id:int}")]
    public async Task<IActionResult> GetMatter(int id)
    {
        var client = await GetAuthenticatedClientAsync();
        if (client is null) return Unauthorized(new { message = "Please sign in." });

        var now = DateTime.UtcNow;
        var matter = await db.LegalMatters
            .AsNoTracking()
            .Include(m => m.TeamAssignments).ThenInclude(a => a.User)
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

        var assignedTeam = matter.TeamAssignments
            .Where(a => a.RevokedAtUtc == null && a.AccessStartsAtUtc <= now && (a.AccessExpiresAtUtc == null || a.AccessExpiresAtUtc > now))
            .OrderByDescending(a => a.MatterRole == "Lead Attorney")
            .ThenBy(a => a.User.FullName)
            .Select(a => new { fullName = a.User.FullName, matterRole = a.MatterRole })
            .ToList();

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
            matter.MessagingEnabled,
            matter.UpdatedAt,
            AssignedTeam = assignedTeam,
            Retention = new
            {
                matter.ResolvedAtUtc,
                matter.BillsSettledAtUtc,
                matter.RetentionDays,
                matter.RetentionExpiresAtUtc,
                matter.RetentionPolicyNote,
                matter.DataPurgedAtUtc
            },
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
                .Select(x => new { x.Id, x.OriginalFileName, x.ContentType, x.SizeBytes, x.Sha256Hash, x.Category, x.Folder, x.UploadedByRole, x.UploadedByName, x.UploadedAt }),
            Signatures = matter.Signatures
                .OrderByDescending(x => x.RequestedAt)
                .Select(x => new { x.Id, x.Title, x.Status, x.SourceDocumentId, x.SignedDocumentId, x.VerificationCode, x.ExternalProvider, x.RequestedAt, x.SignedAt }),
            Messages = matter.MessagingEnabled
                ? matter.Messages
                    .OrderBy(x => x.CreatedAt)
                    .Select(x => new { x.Id, x.SenderRole, x.SenderName, x.Body, x.CreatedAt })
                    .Cast<object>()
                    .ToList()
                : new List<object>(),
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
        [FromForm] string? folder,
        [FromForm] int? ficaItemId)
    {
        var client = await GetAuthenticatedClientAsync();
        if (client is null) return Unauthorized(new { message = "Please sign in." });

        var matter = await db.LegalMatters.FirstOrDefaultAsync(m => m.Id == id && m.ClientId == client.Id);
        if (matter is null) return NotFound(new { message = "Matter not found." });
        if (matter.DataPurgedAtUtc.HasValue) return BadRequest(new { message = "This matter's records have been purged under POPIA/UK GDPR." });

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
            await WriteAuditAsync(client.Email, "MALWARE_UPLOAD_BLOCKED", "EncryptedDocument", id.ToString(), $"Blocked {file.FileName}: {scan.ThreatName}");
            return BadRequest(new { message = $"Upload blocked by security scan ({scan.ThreatName})." });
        }

        ms.Position = 0;
        var encrypted = await vault.EncryptAndSaveAsync(ms);

        var resolvedFolder = string.IsNullOrWhiteSpace(folder)
            ? (ficaItemId.HasValue ? "FICA" : "General")
            : folder.Trim();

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
            Folder = resolvedFolder,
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

        await WriteAuditAsync(client.Email, "CLIENT_DOCUMENT_UPLOADED", "EncryptedDocument", doc.Id.ToString(), $"{matter.ReferenceNumber}: {doc.OriginalFileName} [{doc.Folder}] (AES-256-GCM)");

        return Ok(new
        {
            doc.Id,
            doc.OriginalFileName,
            doc.ContentType,
            doc.SizeBytes,
            doc.Sha256Hash,
            doc.Category,
            doc.Folder,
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

    [HttpGet("signatures/{sigId:int}/source-pdf")]
    public async Task<IActionResult> GetSignatureSourcePdf(int sigId)
    {
        var client = await GetAuthenticatedClientAsync();
        if (client is null) return Unauthorized(new { message = "Please sign in." });

        var sig = await db.SignatureRequests
            .Include(s => s.Matter)
            .FirstOrDefaultAsync(s => s.Id == sigId && s.Matter.ClientId == client.Id);
        if (sig is null || !sig.SourceDocumentId.HasValue) return NotFound(new { message = "Source PDF not found." });

        var doc = await db.EncryptedDocuments.FirstOrDefaultAsync(d => d.Id == sig.SourceDocumentId.Value && d.MatterId == sig.MatterId);
        if (doc is null) return NotFound(new { message = "Source PDF not found." });

        var bytes = await vault.DecryptAsync(doc.StoredFileName, doc.EncryptionNonceBase64, doc.EncryptionTagBase64, doc.Sha256Hash);
        Response.Headers.CacheControl = "no-store";
        return File(bytes, "application/pdf");
    }

    [HttpPost("signatures/{sigId:int}/sign")]
    public async Task<IActionResult> SignDocument(int sigId, [FromBody] SignDocumentRequest request)
    {
        var client = await GetAuthenticatedClientAsync();
        if (client is null) return Unauthorized(new { message = "Please sign in." });

        if (!request.ConsentAccepted)
            return BadRequest(new { message = "You must confirm electronic execution consent under ECTA Act 25 of 2002." });

        if (string.IsNullOrWhiteSpace(request.SignatureImageBase64))
            return BadRequest(new { message = "Signature image is required." });

        var sig = await db.SignatureRequests
            .Include(s => s.Matter)
            .FirstOrDefaultAsync(s => s.Id == sigId && s.Matter.ClientId == client.Id);
        if (sig is null) return NotFound(new { message = "Signature request not found." });
        if (sig.Status == "Signed") return BadRequest(new { message = "This document has already been signed." });
        if (sig.Matter.DataPurgedAtUtc.HasValue) return BadRequest(new { message = "This matter's records have been purged under POPIA/UK GDPR." });
        if (!sig.SourceDocumentId.HasValue) return BadRequest(new { message = "No source PDF is attached to this request." });

        var sourceDoc = await db.EncryptedDocuments.FirstOrDefaultAsync(d => d.Id == sig.SourceDocumentId.Value && d.MatterId == sig.MatterId);
        if (sourceDoc is null) return NotFound(new { message = "Source PDF not found." });

        var b64 = request.SignatureImageBase64;
        var comma = b64.IndexOf(',');
        if (comma >= 0) b64 = b64[(comma + 1)..];

        byte[] sigPng;
        try
        {
            sigPng = Convert.FromBase64String(b64);
        }
        catch
        {
            return BadRequest(new { message = "Invalid signature image format." });
        }

        if (sigPng.Length > 512 * 1024 || !FileValidationHelper.HasValidMagicBytes(sigPng, ".png"))
            return BadRequest(new { message = "Signature must be a valid PNG image." });

        var sourceBytes = await vault.DecryptAsync(sourceDoc.StoredFileName, sourceDoc.EncryptionNonceBase64, sourceDoc.EncryptionTagBase64, sourceDoc.Sha256Hash);
        var nowUtc = DateTime.UtcNow;
        var signed = pdfSigner.SignPdf(sourceBytes, sigPng, new PdfSigningMetadata(
            sig.Title,
            sig.Matter.ReferenceNumber,
            client.FullName,
            client.Email,
            ClientIp,
            Request.Headers.UserAgent.ToString(),
            sourceDoc.Sha256Hash,
            nowUtc));

        await using var signedMs = new MemoryStream(signed.PdfBytes);
        var encryptedSigned = await vault.EncryptAndSaveAsync(signedMs);

        var baseName = Path.GetFileNameWithoutExtension(sourceDoc.OriginalFileName);
        var signedDoc = new EncryptedDocument
        {
            MatterId = sig.MatterId,
            OriginalFileName = $"{baseName}-SIGNED-{signed.VerificationCode}.pdf",
            StoredFileName = encryptedSigned.StoredFileName,
            ContentType = "application/pdf",
            SizeBytes = encryptedSigned.SizeBytes,
            Sha256Hash = encryptedSigned.Sha256Hash,
            EncryptionNonceBase64 = encryptedSigned.NonceBase64,
            EncryptionTagBase64 = encryptedSigned.TagBase64,
            Category = "Signed Instrument",
            Folder = "Signed Instruments",
            IsClientVisible = true,
            UploadedByRole = "Client",
            UploadedByName = client.FullName,
            UploadedAt = nowUtc
        };
        db.EncryptedDocuments.Add(signedDoc);
        await db.SaveChangesAsync();

        sig.Status = "Signed";
        sig.SignedDocumentId = signedDoc.Id;
        sig.SignedAt = nowUtc;
        sig.SignerIp = ClientIp;
        sig.VerificationCode = signed.VerificationCode;
        sig.Matter.UpdatedAt = nowUtc;

        // Auto-link to Mandate FICA item if applicable
        if (sig.Title.Contains("Mandate", StringComparison.OrdinalIgnoreCase) ||
            sig.Title.Contains("Fee", StringComparison.OrdinalIgnoreCase))
        {
            var mandateFica = await db.MatterFicaItems.FirstOrDefaultAsync(
                f => f.MatterId == sig.MatterId && f.RequirementName.Contains("Mandate") && f.Status == "Pending");
            if (mandateFica is not null)
            {
                mandateFica.Status = "Submitted";
                mandateFica.LinkedDocumentId = signedDoc.Id;
                mandateFica.UpdatedAt = nowUtc;
            }
        }

        await db.SaveChangesAsync();
        await WriteAuditAsync(client.Email, "DOCUMENT_SIGNED", "SignatureRequest", sig.Id.ToString(), $"Executed '{sig.Title}' ({signed.VerificationCode}, seal={signed.SealHash[..12]}...)");

        return Ok(new
        {
            status = sig.Status,
            signedAt = sig.SignedAt,
            verificationCode = sig.VerificationCode,
            signedDocumentId = signedDoc.Id,
            signedFileName = signedDoc.OriginalFileName
        });
    }

    [HttpPost("matters/{id:int}/messages")]
    public async Task<IActionResult> PostMessage(int id, [FromBody] PostMessageRequest request)
    {
        var client = await GetAuthenticatedClientAsync();
        if (client is null) return Unauthorized(new { message = "Please sign in." });

        var matter = await db.LegalMatters.FirstOrDefaultAsync(m => m.Id == id && m.ClientId == client.Id);
        if (matter is null) return NotFound(new { message = "Matter not found." });
        if (matter.DataPurgedAtUtc.HasValue) return BadRequest(new { message = "This matter's records have been purged under POPIA/UK GDPR." });
        if (!matter.MessagingEnabled)
        {
            await WriteAuditAsync(client.Email, "CLIENT_MESSAGE_BLOCKED", "LegalMatter", matter.Id.ToString(), $"Blocked message — secure messaging is disabled on {matter.ReferenceNumber}");
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Secure messaging has not been enabled on this matter yet. Contact your attorney to enable portal messaging." });
        }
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

    private static object ToClientDto(PortalClient client) => new
    {
        client.Id,
        client.FullName,
        client.CompanyName,
        client.Email,
        client.Phone,
        client.MustChangePassword,
        client.TotpEnabled
    };
}
