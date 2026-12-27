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

    private enum MatterCapability
    {
        ViewMatter,
        ViewDocuments,
        UploadDocuments,
        ManageFica,
        RequestSignatures,
        MessageClient,
        ManageLedger,
        ManageTeam,
        EditMatter
    }

    public record MatterCapabilities(
        bool CanViewDocuments,
        bool CanUploadDocuments,
        bool CanManageFica,
        bool CanRequestSignatures,
        bool CanMessageClient,
        bool CanManageLedger,
        bool CanManageTeam,
        bool CanEditMatter,
        bool CanPurge,
        string MyRole);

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
        int LeadAttorneyUserId,
        string? Summary,
        string? NextMilestoneTitle,
        DateTime? NextMilestoneDate,
        int? RetentionDays,
        bool MessagingEnabled = false);

    public record UpdateMatterRequest(
        string Title,
        string? PracticeArea,
        string Status,
        int ProgressPercent,
        int? LeadAttorneyUserId,
        string? Summary,
        string? NextMilestoneTitle,
        DateTime? NextMilestoneDate,
        bool? MessagingEnabled = null);

    public record ToggleMessagingRequest(bool Enabled);

    public record AssignTeamMemberRequest(
        int UserId,
        string MatterRole,
        bool CanViewDocuments,
        bool CanUploadDocuments,
        bool CanManageFica,
        bool CanRequestSignatures,
        bool CanMessageClient,
        bool CanManageLedger,
        bool CanManageTeam,
        int? AccessDurationDays,
        DateTime? AccessExpiresAtUtc,
        string? Notes);

    public record UpdateRetentionRequest(
        bool? MarkResolved,
        bool? MarkBillsSettled,
        int? RetentionDays,
        string? RetentionPolicyNote,
        DateTime? OverrideExpiresAtUtc);

    public record PurgeMatterDataRequest(string ConfirmReference, string Reason);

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
    private int CurrentUserId => CurrentAuth?.User.Id ?? 0;
    private string CurrentEmail => CurrentAuth?.User.Email ?? "admin";
    private string CurrentName => CurrentAuth?.User.FullName ?? CurrentEmail;
    private bool HasFirmOversight => CurrentAuth?.User.IsSuperUser == true || CurrentAuth?.Permissions.Contains(Permissions.PortalOversight) == true;
    private bool HasPurgePermission => CurrentAuth?.User.IsSuperUser == true || CurrentAuth?.Permissions.Contains(Permissions.PortalPurge) == true;
    private bool HasMessagePermission => CurrentAuth?.User.IsSuperUser == true || CurrentAuth?.Permissions.Contains(Permissions.PortalMessage) == true;
    private string ClientIp => Request.Headers["CF-Connecting-IP"].FirstOrDefault() ?? HttpContext.Connection.RemoteIpAddress?.ToString() ?? string.Empty;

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

    private async Task<List<int>> GetAssignedMatterIdsAsync()
    {
        var now = DateTime.UtcNow;
        return await db.MatterTeamAssignments
            .AsNoTracking()
            .Where(a =>
                a.UserId == CurrentUserId &&
                a.RevokedAtUtc == null &&
                a.AccessStartsAtUtc <= now &&
                (a.AccessExpiresAtUtc == null || a.AccessExpiresAtUtc > now))
            .Select(a => a.MatterId)
            .Distinct()
            .ToListAsync();
    }

    private async Task<MatterTeamAssignment?> GetActiveAssignmentAsync(int matterId, int userId)
    {
        var now = DateTime.UtcNow;
        return await db.MatterTeamAssignments
            .AsNoTracking()
            .Where(a =>
                a.MatterId == matterId &&
                a.UserId == userId &&
                a.RevokedAtUtc == null &&
                a.AccessStartsAtUtc <= now &&
                (a.AccessExpiresAtUtc == null || a.AccessExpiresAtUtc > now))
            .OrderByDescending(a => a.AssignedAtUtc)
            .FirstOrDefaultAsync();
    }

    private async Task<(IActionResult? Denied, MatterCapabilities Caps)> AuthorizeMatterAsync(int matterId, MatterCapability cap)
    {
        if (HasFirmOversight)
        {
            var oversightCaps = new MatterCapabilities(
                CanViewDocuments: true,
                CanUploadDocuments: true,
                CanManageFica: true,
                CanRequestSignatures: true,
                CanMessageClient: HasMessagePermission,
                CanManageLedger: true,
                CanManageTeam: true,
                CanEditMatter: true,
                CanPurge: HasPurgePermission,
                MyRole: CurrentAuth?.User.IsSuperUser == true ? "Super Admin (Firm Oversight)" : "Managing Partner (Oversight)");
            if (cap == MatterCapability.MessageClient && !oversightCaps.CanMessageClient)
            {
                await WriteAuditAsync(
                    "MATTER_CAPABILITY_DENIED",
                    "LegalMatter",
                    matterId.ToString(),
                    "Oversight role lacks explicit 'portal:message' permission");
                return (
                    StatusCode(StatusCodes.Status403Forbidden, new { message = "Access denied: explicit 'portal:message' role permission is required for secure messaging." }),
                    oversightCaps);
            }
            return (null, oversightCaps);
        }

        var a = await GetActiveAssignmentAsync(matterId, CurrentUserId);
        if (a is null)
        {
            await WriteAuditAsync(
                "MATTER_ACCESS_DENIED",
                "LegalMatter",
                matterId.ToString(),
                $"Blocked by Ethical Wall ({cap}) — user not actively assigned or assignment expired/revoked");
            return (
                StatusCode(StatusCodes.Status403Forbidden, new { message = "Access denied by Ethical Wall: you are not actively assigned to this matter." }),
                new MatterCapabilities(false, false, false, false, false, false, false, false, false, "Unassigned"));
        }

        var caps = new MatterCapabilities(
            CanViewDocuments: a.CanViewDocuments,
            CanUploadDocuments: a.CanUploadDocuments,
            CanManageFica: a.CanManageFica,
            CanRequestSignatures: a.CanRequestSignatures,
            CanMessageClient: HasMessagePermission && a.CanMessageClient,
            CanManageLedger: a.CanManageLedger,
            CanManageTeam: a.CanManageTeam,
            CanEditMatter: a.MatterRole == "Lead Attorney" || a.CanManageTeam || a.CanManageFica,
            CanPurge: HasPurgePermission,
            MyRole: a.MatterRole);

        var allowed = cap switch
        {
            MatterCapability.ViewMatter => true,
            MatterCapability.ViewDocuments => caps.CanViewDocuments,
            MatterCapability.UploadDocuments => caps.CanUploadDocuments,
            MatterCapability.ManageFica => caps.CanManageFica,
            MatterCapability.RequestSignatures => caps.CanRequestSignatures,
            MatterCapability.MessageClient => caps.CanMessageClient,
            MatterCapability.ManageLedger => caps.CanManageLedger,
            MatterCapability.ManageTeam => caps.CanManageTeam,
            MatterCapability.EditMatter => caps.CanEditMatter,
            _ => false
        };

        if (!allowed)
        {
            await WriteAuditAsync(
                "MATTER_CAPABILITY_DENIED",
                "LegalMatter",
                matterId.ToString(),
                $"Role '{a.MatterRole}' blocked from '{cap}'");
            return (
                StatusCode(StatusCodes.Status403Forbidden, new { message = $"Access denied: your assignment ({a.MatterRole}) does not permit {cap}." }),
                caps);
        }

        return (null, caps);
    }

    private async Task<bool> CanAccessClientAsync(int clientId)
    {
        if (HasFirmOversight) return true;
        var assignedMatterIds = await GetAssignedMatterIdsAsync();
        return await db.PortalClients.AnyAsync(c =>
            c.Id == clientId &&
            (c.Matters.Any(m => assignedMatterIds.Contains(m.Id)) ||
             (c.CreatedByEmail == CurrentEmail && !c.Matters.Any())));
    }

    private static DateTime? ComputeRetentionExpiry(DateTime? resolvedAt, DateTime? billsSettledAt, int retentionDays)
    {
        if (!resolvedAt.HasValue || !billsSettledAt.HasValue) return null;
        var anchor = resolvedAt.Value >= billsSettledAt.Value ? resolvedAt.Value : billsSettledAt.Value;
        return anchor.AddDays(Math.Clamp(retentionDays, 0, 3650));
    }

    // ---- Staff Directory (real DB users eligible for portal assignment) ----
    [HttpGet("staff")]
    [RequirePermission(Permissions.PortalRead)]
    public async Task<IActionResult> ListStaff()
    {
        var users = await db.Users
            .AsNoTracking()
            .Where(u => u.IsActive)
            .Include(u => u.UserRoles).ThenInclude(ur => ur.Role)
            .Include(u => u.GroupMemberships).ThenInclude(gm => gm.UserGroup)
                .ThenInclude(g => g.GroupRoles).ThenInclude(gr => gr.Role)
            .OrderByDescending(u => u.IsSuperUser)
            .ThenBy(u => u.FullName)
            .ToListAsync();

        var staff = users
            .Where(u =>
            {
                if (u.IsSuperUser) return true;
                var perms = u.UserRoles.SelectMany(ur => ur.Role.Permissions)
                    .Concat(u.GroupMemberships.SelectMany(gm => gm.UserGroup.GroupRoles.SelectMany(gr => gr.Role.Permissions)));
                return perms.Contains(Permissions.PortalRead, StringComparer.OrdinalIgnoreCase);
            })
            .Select(u => new
            {
                u.Id,
                u.FullName,
                u.Email,
                u.IsSuperUser,
                Roles = u.UserRoles.Select(ur => ur.Role.Name).Distinct().OrderBy(n => n).ToList()
            })
            .ToList();

        return Ok(staff);
    }

    // ---- Clients ----
    [HttpGet("clients")]
    [RequirePermission(Permissions.PortalRead)]
    public async Task<IActionResult> ListClients()
    {
        var query = db.PortalClients.AsNoTracking().AsQueryable();

        if (!HasFirmOversight)
        {
            var assignedIds = await GetAssignedMatterIdsAsync();
            query = query.Where(c =>
                c.Matters.Any(m => assignedIds.Contains(m.Id)) ||
                (c.CreatedByEmail == CurrentEmail && !c.Matters.Any()));
        }

        var clients = await query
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
                client.CreatedByEmail,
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
        if (!await CanAccessClientAsync(id))
        {
            await WriteAuditAsync("CLIENT_ACCESS_DENIED", "PortalClient", id.ToString(), "Blocked update on unassigned client");
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Access denied by Ethical Wall: you are not assigned to any matter for this client." });
        }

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
        if (!await CanAccessClientAsync(id))
        {
            await WriteAuditAsync("CLIENT_ACCESS_DENIED", "PortalClient", id.ToString(), "Blocked credential reissue on unassigned client");
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Access denied by Ethical Wall: you are not assigned to any matter for this client." });
        }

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
        var now = DateTime.UtcNow;
        var query = db.LegalMatters
            .AsNoTracking()
            .Include(m => m.Client)
            .Include(m => m.TeamAssignments)
            .AsQueryable();

        if (!HasFirmOversight)
        {
            var assignedIds = await GetAssignedMatterIdsAsync();
            query = query.Where(m => assignedIds.Contains(m.Id));
        }

        if (clientId.HasValue) query = query.Where(m => m.ClientId == clientId.Value);

        var mattersList = await query.OrderByDescending(m => m.UpdatedAt).ToListAsync();
        var matterIds = mattersList.Select(m => m.Id).ToList();

        var docCounts = await db.EncryptedDocuments.AsNoTracking()
            .Where(d => matterIds.Contains(d.MatterId))
            .GroupBy(d => d.MatterId)
            .Select(g => new { g.Key, Cnt = g.Count() })
            .ToDictionaryAsync(x => x.Key, x => x.Cnt);

        var ficaCounts = await db.MatterFicaItems.AsNoTracking()
            .Where(f => matterIds.Contains(f.MatterId) && f.Status != "Verified")
            .GroupBy(f => f.MatterId)
            .Select(g => new { g.Key, Cnt = g.Count() })
            .ToDictionaryAsync(x => x.Key, x => x.Cnt);

        var sigCounts = await db.SignatureRequests.AsNoTracking()
            .Where(s => matterIds.Contains(s.MatterId) && (s.Status == "Pending" || s.Status == "Viewed"))
            .GroupBy(s => s.MatterId)
            .Select(g => new { g.Key, Cnt = g.Count() })
            .ToDictionaryAsync(x => x.Key, x => x.Cnt);

        var result = mattersList.Select(m =>
        {
            var activeTeam = m.TeamAssignments
                .Where(a => a.RevokedAtUtc == null && a.AccessStartsAtUtc <= now && (a.AccessExpiresAtUtc == null || a.AccessExpiresAtUtc > now))
                .ToList();
            var myAssignment = activeTeam.FirstOrDefault(a => a.UserId == CurrentUserId);
            return new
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
                m.LeadAttorneyUserId,
                m.Summary,
                m.NextMilestoneTitle,
                m.NextMilestoneDate,
                m.MessagingEnabled,
                m.CreatedAt,
                m.UpdatedAt,
                m.ResolvedAtUtc,
                m.BillsSettledAtUtc,
                m.RetentionDays,
                m.RetentionExpiresAtUtc,
                m.DataPurgedAtUtc,
                TeamCount = activeTeam.Count,
                MyRole = myAssignment?.MatterRole ?? (HasFirmOversight ? "Oversight" : "Unassigned"),
                DocumentCount = docCounts.GetValueOrDefault(m.Id),
                PendingFicaCount = ficaCounts.GetValueOrDefault(m.Id),
                PendingSignatureCount = sigCounts.GetValueOrDefault(m.Id)
            };
        });

        return Ok(result);
    }

    [HttpGet("matters/{id:int}")]
    [RequirePermission(Permissions.PortalRead)]
    public async Task<IActionResult> GetMatter(int id)
    {
        var (denied, caps) = await AuthorizeMatterAsync(id, MatterCapability.ViewMatter);
        if (denied is not null) return denied;

        var matter = await db.LegalMatters
            .AsNoTracking()
            .Include(m => m.Client)
            .Include(m => m.TeamAssignments).ThenInclude(t => t.User)
            .Include(m => m.Milestones)
            .Include(m => m.FicaItems)
            .Include(m => m.Documents)
            .Include(m => m.Signatures)
            .Include(m => m.Messages)
            .Include(m => m.LedgerEntries)
            .FirstOrDefaultAsync(m => m.Id == id);

        if (matter is null) return NotFound(new { message = "Matter not found." });

        return Ok(MapMatterDetail(matter, caps));
    }

    [HttpPost("matters")]
    [RequirePermission(Permissions.PortalCreate)]
    public async Task<IActionResult> CreateMatter([FromBody] CreateMatterRequest request)
    {
        var client = await db.PortalClients.FindAsync(request.ClientId);
        if (client is null) return BadRequest(new { message = "Selected client does not exist." });
        if (string.IsNullOrWhiteSpace(request.Title))
            return BadRequest(new { message = "Matter title is required." });

        if (request.LeadAttorneyUserId <= 0)
            return BadRequest(new { message = "Please select an active registered user as Lead Attorney." });

        if (!HasFirmOversight && request.LeadAttorneyUserId != CurrentUserId)
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Without firm-wide oversight, you can only open matters with yourself as Lead Attorney." });

        var leadUser = await db.Users.FirstOrDefaultAsync(u => u.Id == request.LeadAttorneyUserId && u.IsActive);
        if (leadUser is null)
            return BadRequest(new { message = "Selected Lead Attorney user was not found or is inactive." });

        var count = await db.LegalMatters.CountAsync();
        var refNo = $"DR-{DateTime.UtcNow:yyyy}-{count + 1:D4}";
        while (await db.LegalMatters.AnyAsync(m => m.ReferenceNumber == refNo))
        {
            count++;
            refNo = $"DR-{DateTime.UtcNow:yyyy}-{count + 1:D4}";
        }

        var now = DateTime.UtcNow;
        var matter = new LegalMatter
        {
            ReferenceNumber = refNo,
            ClientId = client.Id,
            Title = request.Title.Trim(),
            PracticeArea = request.PracticeArea?.Trim() ?? "Corporate & Commercial Law",
            Status = string.IsNullOrWhiteSpace(request.Status) ? "Onboarding & FICA" : request.Status.Trim(),
            ProgressPercent = Math.Clamp(request.ProgressPercent, 0, 100),
            LeadAttorney = leadUser.FullName,
            LeadAttorneyUserId = leadUser.Id,
            Summary = request.Summary?.Trim() ?? string.Empty,
            NextMilestoneTitle = request.NextMilestoneTitle?.Trim() ?? "Complete FICA verification & sign mandate",
            NextMilestoneDate = request.NextMilestoneDate ?? now.AddDays(7),
            MessagingEnabled = request.MessagingEnabled,
            RetentionDays = Math.Clamp(request.RetentionDays ?? 1825, 0, 3650),
            CreatedAt = now,
            UpdatedAt = now
        };

        var leadAssignment = new MatterTeamAssignment
        {
            UserId = leadUser.Id,
            User = leadUser,
            MatterRole = "Lead Attorney",
            CanViewDocuments = true,
            CanUploadDocuments = true,
            CanManageFica = true,
            CanRequestSignatures = true,
            CanMessageClient = false, // Opt-in only: must be explicitly assigned
            CanManageLedger = true,
            CanManageTeam = true,
            AccessStartsAtUtc = now,
            AssignedByEmail = CurrentEmail,
            AssignedAtUtc = now,
            Notes = "Auto-assigned Lead Attorney at matter creation."
        };
        matter.TeamAssignments.Add(leadAssignment);

        matter.Milestones.Add(new MatterMilestone
        {
            Title = "Matter Opened — Intake & FICA Verification",
            Description = "Encrypted client vault created and onboarding FICA requirements issued.",
            EventDate = now,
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
                UpdatedAt = now
            });
        }

        db.LegalMatters.Add(matter);
        await db.SaveChangesAsync();
        await WriteAuditAsync("MATTER_CREATED", "LegalMatter", matter.Id.ToString(), $"Opened {matter.ReferenceNumber} for {client.Email} (lead={leadUser.Email})");

        matter.Client = client;
        var caps = new MatterCapabilities(true, true, true, true, HasMessagePermission && !HasFirmOversight ? false : HasMessagePermission, true, true, true, HasPurgePermission, HasFirmOversight ? "Oversight" : "Lead Attorney");
        return Created($"/api/admin/portal/matters/{matter.Id}", MapMatterDetail(matter, caps));
    }

    [HttpPut("matters/{id:int}")]
    [RequirePermission(Permissions.PortalUpdate)]
    public async Task<IActionResult> UpdateMatter(int id, [FromBody] UpdateMatterRequest request)
    {
        var (denied, caps) = await AuthorizeMatterAsync(id, MatterCapability.EditMatter);
        if (denied is not null) return denied;

        var matter = await db.LegalMatters.FindAsync(id);
        if (matter is null) return NotFound(new { message = "Matter not found." });

        matter.Title = request.Title.Trim();
        if (!string.IsNullOrWhiteSpace(request.PracticeArea)) matter.PracticeArea = request.PracticeArea.Trim();
        matter.Status = request.Status.Trim();
        matter.ProgressPercent = Math.Clamp(request.ProgressPercent, 0, 100);
        matter.Summary = request.Summary?.Trim() ?? string.Empty;
        matter.NextMilestoneTitle = request.NextMilestoneTitle?.Trim() ?? string.Empty;
        matter.NextMilestoneDate = request.NextMilestoneDate;
        if (request.MessagingEnabled.HasValue && (HasFirmOversight || caps.CanManageTeam || caps.CanEditMatter))
        {
            matter.MessagingEnabled = request.MessagingEnabled.Value;
        }

        if (request.LeadAttorneyUserId.HasValue && request.LeadAttorneyUserId.Value != matter.LeadAttorneyUserId)
        {
            if (!HasFirmOversight && !caps.CanManageTeam)
                return StatusCode(StatusCodes.Status403Forbidden, new { message = "Only Firm Oversight or a Team Manager can reassign the Lead Attorney." });

            var newLead = await db.Users.FirstOrDefaultAsync(u => u.Id == request.LeadAttorneyUserId.Value && u.IsActive);
            if (newLead is null)
                return BadRequest(new { message = "Selected Lead Attorney user was not found or is inactive." });

            matter.LeadAttorneyUserId = newLead.Id;
            matter.LeadAttorney = newLead.FullName;

            var existingActive = await GetActiveAssignmentAsync(id, newLead.Id);
            if (existingActive is null)
            {
                db.MatterTeamAssignments.Add(new MatterTeamAssignment
                {
                    MatterId = id,
                    UserId = newLead.Id,
                    MatterRole = "Lead Attorney",
                    CanViewDocuments = true,
                    CanUploadDocuments = true,
                    CanManageFica = true,
                    CanRequestSignatures = true,
                    CanMessageClient = true,
                    CanManageLedger = true,
                    CanManageTeam = true,
                    AccessStartsAtUtc = DateTime.UtcNow,
                    AssignedByEmail = CurrentEmail,
                    AssignedAtUtc = DateTime.UtcNow,
                    Notes = "Assigned when Lead Attorney was changed."
                });
            }
        }

        if ((matter.Status.Equals("Resolved", StringComparison.OrdinalIgnoreCase) ||
             matter.Status.Equals("Closed", StringComparison.OrdinalIgnoreCase)) &&
            !matter.ResolvedAtUtc.HasValue)
        {
            matter.ResolvedAtUtc = DateTime.UtcNow;
            matter.RetentionExpiresAtUtc = ComputeRetentionExpiry(matter.ResolvedAtUtc, matter.BillsSettledAtUtc, matter.RetentionDays);
        }

        matter.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        await WriteAuditAsync("MATTER_UPDATED", "LegalMatter", matter.Id.ToString(), $"Updated {matter.ReferenceNumber}: {matter.Status} ({matter.ProgressPercent}%)");

        return Ok(new
        {
            matter.Id,
            matter.ReferenceNumber,
            matter.Status,
            matter.ProgressPercent,
            matter.LeadAttorney,
            matter.LeadAttorneyUserId,
            matter.ResolvedAtUtc,
            matter.RetentionExpiresAtUtc,
            matter.UpdatedAt
        });
    }

    // ---- Ethical Wall & Timed Team Assignments ----
    [HttpPost("matters/{id:int}/team")]
    [RequirePermission(Permissions.PortalUpdate)]
    public async Task<IActionResult> AssignTeamMember(int id, [FromBody] AssignTeamMemberRequest request)
    {
        var (denied, _) = await AuthorizeMatterAsync(id, MatterCapability.ManageTeam);
        if (denied is not null) return denied;

        var matter = await db.LegalMatters.FindAsync(id);
        if (matter is null) return NotFound(new { message = "Matter not found." });
        if (matter.DataPurgedAtUtc.HasValue)
            return BadRequest(new { message = "Matter data has been purged; team assignments are locked." });

        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == request.UserId && u.IsActive);
        if (user is null) return BadRequest(new { message = "Selected staff user not found or inactive." });

        var now = DateTime.UtcNow;
        var priorActive = await db.MatterTeamAssignments
            .Where(a => a.MatterId == id && a.UserId == user.Id && a.RevokedAtUtc == null)
            .ToListAsync();
        foreach (var old in priorActive)
        {
            old.RevokedAtUtc = now;
            old.RevokedByEmail = CurrentEmail;
        }

        DateTime? expiresAt = null;
        if (request.AccessExpiresAtUtc.HasValue)
        {
            expiresAt = request.AccessExpiresAtUtc.Value.ToUniversalTime();
        }
        else if (request.AccessDurationDays.HasValue && request.AccessDurationDays.Value > 0)
        {
            expiresAt = now.AddDays(Math.Clamp(request.AccessDurationDays.Value, 1, 1825));
        }

        var assignment = new MatterTeamAssignment
        {
            MatterId = id,
            UserId = user.Id,
            MatterRole = string.IsNullOrWhiteSpace(request.MatterRole) ? "Paralegal" : request.MatterRole.Trim(),
            CanViewDocuments = request.CanViewDocuments,
            CanUploadDocuments = request.CanUploadDocuments,
            CanManageFica = request.CanManageFica,
            CanRequestSignatures = request.CanRequestSignatures,
            CanMessageClient = request.CanMessageClient,
            CanManageLedger = request.CanManageLedger,
            CanManageTeam = request.CanManageTeam,
            AccessStartsAtUtc = now,
            AccessExpiresAtUtc = expiresAt,
            AssignedByEmail = CurrentEmail,
            AssignedAtUtc = now,
            Notes = request.Notes?.Trim() ?? string.Empty
        };

        db.MatterTeamAssignments.Add(assignment);
        await db.SaveChangesAsync();
        await WriteAuditAsync(
            "TEAM_MEMBER_ASSIGNED",
            "LegalMatter",
            id.ToString(),
            $"Assigned {user.Email} as {assignment.MatterRole} (expires={(expiresAt.HasValue ? expiresAt.Value.ToString("u") : "none")})");

        return Ok(MapTeamAssignment(assignment, user, now));
    }

    [HttpDelete("team/{assignmentId:int}")]
    [RequirePermission(Permissions.PortalUpdate)]
    public async Task<IActionResult> RevokeTeamMember(int assignmentId)
    {
        var assignment = await db.MatterTeamAssignments
            .Include(a => a.User)
            .FirstOrDefaultAsync(a => a.Id == assignmentId);
        if (assignment is null) return NotFound(new { message = "Team assignment not found." });

        var (denied, _) = await AuthorizeMatterAsync(assignment.MatterId, MatterCapability.ManageTeam);
        if (denied is not null) return denied;

        if (assignment.RevokedAtUtc.HasValue) return NoContent();

        if (assignment.MatterRole.Equals("Lead Attorney", StringComparison.OrdinalIgnoreCase) && !HasFirmOversight)
        {
            var otherLeads = await db.MatterTeamAssignments.AnyAsync(a =>
                a.MatterId == assignment.MatterId &&
                a.Id != assignment.Id &&
                a.RevokedAtUtc == null &&
                a.MatterRole == "Lead Attorney");
            if (!otherLeads)
                return BadRequest(new { message = "Cannot revoke the sole active Lead Attorney without firm-wide oversight." });
        }

        assignment.RevokedAtUtc = DateTime.UtcNow;
        assignment.RevokedByEmail = CurrentEmail;
        await db.SaveChangesAsync();
        await WriteAuditAsync(
            "TEAM_MEMBER_REVOKED",
            "LegalMatter",
            assignment.MatterId.ToString(),
            $"Revoked {assignment.User.Email} ({assignment.MatterRole})");

        return NoContent();
    }

    // ---- POPIA / UK GDPR Retention & Cryptographic Purge ----
    [HttpPut("matters/{id:int}/retention")]
    [RequirePermission(Permissions.PortalUpdate)]
    public async Task<IActionResult> UpdateRetention(int id, [FromBody] UpdateRetentionRequest request)
    {
        var (denied, _) = await AuthorizeMatterAsync(id, MatterCapability.EditMatter);
        if (denied is not null) return denied;

        var matter = await db.LegalMatters.FindAsync(id);
        if (matter is null) return NotFound(new { message = "Matter not found." });
        if (matter.DataPurgedAtUtc.HasValue)
            return BadRequest(new { message = "Matter data has already been cryptographically purged." });

        var now = DateTime.UtcNow;
        if (request.MarkResolved == true && !matter.ResolvedAtUtc.HasValue)
        {
            matter.ResolvedAtUtc = now;
            if (!matter.Status.Equals("Resolved", StringComparison.OrdinalIgnoreCase) &&
                !matter.Status.Equals("Closed", StringComparison.OrdinalIgnoreCase))
            {
                matter.Status = "Resolved";
                matter.ProgressPercent = 100;
            }
        }
        else if (request.MarkResolved == false)
        {
            matter.ResolvedAtUtc = null;
        }

        if (request.MarkBillsSettled == true && !matter.BillsSettledAtUtc.HasValue)
        {
            matter.BillsSettledAtUtc = now;
        }
        else if (request.MarkBillsSettled == false)
        {
            matter.BillsSettledAtUtc = null;
        }

        if (request.RetentionDays.HasValue)
        {
            matter.RetentionDays = Math.Clamp(request.RetentionDays.Value, 0, 3650);
        }

        if (request.RetentionPolicyNote is not null)
        {
            matter.RetentionPolicyNote = request.RetentionPolicyNote.Trim();
        }

        matter.RetentionExpiresAtUtc = request.OverrideExpiresAtUtc.HasValue
            ? request.OverrideExpiresAtUtc.Value.ToUniversalTime()
            : ComputeRetentionExpiry(matter.ResolvedAtUtc, matter.BillsSettledAtUtc, matter.RetentionDays);

        matter.UpdatedAt = now;
        await db.SaveChangesAsync();
        await WriteAuditAsync(
            "RETENTION_POLICY_UPDATED",
            "LegalMatter",
            matter.Id.ToString(),
            $"{matter.ReferenceNumber}: resolved={matter.ResolvedAtUtc:u}, settled={matter.BillsSettledAtUtc:u}, retentionDays={matter.RetentionDays}, expires={matter.RetentionExpiresAtUtc:u}");

        return Ok(new
        {
            matter.ResolvedAtUtc,
            matter.BillsSettledAtUtc,
            matter.RetentionDays,
            matter.RetentionExpiresAtUtc,
            matter.RetentionPolicyNote,
            matter.DataPurgedAtUtc,
            isPurgeDue = matter.RetentionExpiresAtUtc.HasValue && matter.RetentionExpiresAtUtc.Value <= now
        });
    }

    [HttpGet("retention-alerts")]
    [RequirePermission(Permissions.PortalRead)]
    public async Task<IActionResult> GetRetentionAlerts()
    {
        var now = DateTime.UtcNow;
        var soon = now.AddDays(30);
        var assignSoon = now.AddDays(7);

        var matterQuery = db.LegalMatters.AsNoTracking().Include(m => m.Client).AsQueryable();
        var assignQuery = db.MatterTeamAssignments.AsNoTracking()
            .Include(a => a.Matter)
            .Include(a => a.User)
            .AsQueryable();

        if (!HasFirmOversight)
        {
            var assignedIds = await GetAssignedMatterIdsAsync();
            matterQuery = matterQuery.Where(m => assignedIds.Contains(m.Id));
            assignQuery = assignQuery.Where(a => assignedIds.Contains(a.MatterId));
        }

        var matters = await matterQuery.Where(m => m.DataPurgedAtUtc == null).ToListAsync();

        var purgeDueMatters = matters
            .Where(m => m.RetentionExpiresAtUtc.HasValue && m.RetentionExpiresAtUtc.Value <= now)
            .OrderBy(m => m.RetentionExpiresAtUtc)
            .Select(m => new { m.Id, m.ReferenceNumber, m.Title, ClientName = m.Client.FullName, m.ResolvedAtUtc, m.BillsSettledAtUtc, m.RetentionExpiresAtUtc, m.RetentionDays })
            .ToList();

        var awaitingSettlementMatters = matters
            .Where(m => m.ResolvedAtUtc.HasValue && !m.BillsSettledAtUtc.HasValue)
            .OrderBy(m => m.ResolvedAtUtc)
            .Select(m => new { m.Id, m.ReferenceNumber, m.Title, ClientName = m.Client.FullName, m.ResolvedAtUtc, m.RetentionDays })
            .ToList();

        var upcomingPurgeMatters = matters
            .Where(m => m.RetentionExpiresAtUtc.HasValue && m.RetentionExpiresAtUtc.Value > now && m.RetentionExpiresAtUtc.Value <= soon)
            .OrderBy(m => m.RetentionExpiresAtUtc)
            .Select(m => new { m.Id, m.ReferenceNumber, m.Title, ClientName = m.Client.FullName, m.RetentionExpiresAtUtc, m.RetentionDays })
            .ToList();

        var expiringAssignments = await assignQuery
            .Where(a => a.RevokedAtUtc == null && a.AccessExpiresAtUtc != null && a.AccessExpiresAtUtc > now && a.AccessExpiresAtUtc <= assignSoon)
            .OrderBy(a => a.AccessExpiresAtUtc)
            .Select(a => new
            {
                a.Id,
                a.MatterId,
                MatterReference = a.Matter.ReferenceNumber,
                MatterTitle = a.Matter.Title,
                UserName = a.User.FullName,
                UserEmail = a.User.Email,
                a.MatterRole,
                a.AccessExpiresAtUtc
            })
            .ToListAsync();

        return Ok(new
        {
            purgeDueMatters,
            awaitingSettlementMatters,
            upcomingPurgeMatters,
            expiringAssignments
        });
    }

    [HttpPost("matters/{id:int}/purge-data")]
    [RequirePermission(Permissions.PortalPurge)]
    public async Task<IActionResult> PurgeMatterData(int id, [FromBody] PurgeMatterDataRequest request)
    {
        if (!HasFirmOversight)
        {
            var (denied, _) = await AuthorizeMatterAsync(id, MatterCapability.ViewMatter);
            if (denied is not null) return denied;
        }

        var matter = await db.LegalMatters
            .Include(m => m.Documents)
            .Include(m => m.Messages)
            .Include(m => m.Signatures)
            .Include(m => m.FicaItems)
            .Include(m => m.TeamAssignments)
            .FirstOrDefaultAsync(m => m.Id == id);

        if (matter is null) return NotFound(new { message = "Matter not found." });
        if (matter.DataPurgedAtUtc.HasValue)
            return BadRequest(new { message = "This matter's personal data has already been purged." });

        if (!string.Equals(request.ConfirmReference?.Trim(), matter.ReferenceNumber, StringComparison.Ordinal))
            return BadRequest(new { message = $"Confirmation failed: type exact reference '{matter.ReferenceNumber}' to purge data." });

        if (string.IsNullOrWhiteSpace(request.Reason))
            return BadRequest(new { message = "A compliance reason is required for the erasure audit certificate." });

        var docCount = matter.Documents.Count;
        var msgCount = matter.Messages.Count;
        var sigCount = matter.Signatures.Count;
        var now = DateTime.UtcNow;

        foreach (var doc in matter.Documents)
        {
            vault.SecureDelete(doc.StoredFileName);
        }

        var docIds = matter.Documents.Select(d => d.Id).ToList();
        if (docIds.Count > 0)
        {
            var shareLinks = await db.VaultShareLinks.Where(l => docIds.Contains(l.DocumentId)).ToListAsync();
            db.VaultShareLinks.RemoveRange(shareLinks);
        }

        db.EncryptedDocuments.RemoveRange(matter.Documents);
        db.MatterMessages.RemoveRange(matter.Messages);
        db.SignatureRequests.RemoveRange(matter.Signatures);

        foreach (var f in matter.FicaItems)
        {
            f.LinkedDocumentId = null;
            f.Notes = string.Empty;
            f.Status = "Purged";
            f.UpdatedAt = now;
        }

        foreach (var a in matter.TeamAssignments.Where(x => x.RevokedAtUtc == null))
        {
            a.RevokedAtUtc = now;
            a.RevokedByEmail = CurrentEmail;
        }

        matter.Status = "Data Purged (POPIA/GDPR)";
        matter.DataPurgedAtUtc = now;
        matter.DataPurgedByEmail = CurrentEmail;
        matter.PurgeReason = request.Reason.Trim();
        matter.UpdatedAt = now;

        await db.SaveChangesAsync();
        await WriteAuditAsync(
            "MATTER_DATA_PURGED",
            "LegalMatter",
            matter.Id.ToString(),
            $"POPIA/GDPR cryptographic erasure for {matter.ReferenceNumber}: {docCount} docs, {msgCount} messages, {sigCount} signatures wiped. Reason: {matter.PurgeReason}");

        return Ok(new
        {
            matter.Id,
            matter.ReferenceNumber,
            matter.Status,
            matter.DataPurgedAtUtc,
            matter.DataPurgedByEmail,
            matter.PurgeReason,
            purgedDocuments = docCount,
            purgedMessages = msgCount,
            purgedSignatures = sigCount
        });
    }

    // ---- Milestones ----
    [HttpPost("matters/{id:int}/milestones")]
    [RequirePermission(Permissions.PortalUpdate)]
    public async Task<IActionResult> AddMilestone(int id, [FromBody] MilestoneRequest request)
    {
        var (denied, _) = await AuthorizeMatterAsync(id, MatterCapability.EditMatter);
        if (denied is not null) return denied;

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

        var (denied, _) = await AuthorizeMatterAsync(ms.MatterId, MatterCapability.EditMatter);
        if (denied is not null) return denied;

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

        var (denied, _) = await AuthorizeMatterAsync(ms.MatterId, MatterCapability.EditMatter);
        if (denied is not null) return denied;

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

        var (denied, _) = await AuthorizeMatterAsync(item.MatterId, MatterCapability.ManageFica);
        if (denied is not null) return denied;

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
        var (denied, _) = await AuthorizeMatterAsync(id, MatterCapability.UploadDocuments);
        if (denied is not null) return denied;

        var matter = await db.LegalMatters.FindAsync(id);
        if (matter is null) return NotFound(new { message = "Matter not found." });
        if (matter.DataPurgedAtUtc.HasValue)
            return BadRequest(new { message = "Matter data has been purged under POPIA/GDPR; uploads are blocked." });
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

        var (denied, _) = await AuthorizeMatterAsync(doc.MatterId, MatterCapability.UploadDocuments);
        if (denied is not null) return denied;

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

        var (denied, _) = await AuthorizeMatterAsync(doc.MatterId, MatterCapability.ViewDocuments);
        if (denied is not null) return denied;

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

        var (denied, _) = await AuthorizeMatterAsync(doc.MatterId, MatterCapability.UploadDocuments);
        if (denied is not null) return denied;

        vault.SecureDelete(doc.StoredFileName);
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
        var (denied, _) = await AuthorizeMatterAsync(id, MatterCapability.ViewDocuments);
        if (denied is not null) return denied;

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
        var doc = await db.EncryptedDocuments.Include(d => d.Matter).FirstOrDefaultAsync(d => d.Id == docId);
        if (doc is null) return NotFound(new { message = "Document not found." });

        var (denied, _) = await AuthorizeMatterAsync(doc.MatterId, MatterCapability.UploadDocuments);
        if (denied is not null) return denied;

        if (doc.Matter.DataPurgedAtUtc.HasValue)
            return BadRequest(new { message = "Matter data has been purged under POPIA/GDPR." });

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
        var link = await db.VaultShareLinks.Include(l => l.Document).FirstOrDefaultAsync(l => l.Id == linkId);
        if (link is null) return NotFound(new { message = "Share link not found." });

        var (denied, _) = await AuthorizeMatterAsync(link.Document.MatterId, MatterCapability.UploadDocuments);
        if (denied is not null) return denied;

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
        var (denied, _) = await AuthorizeMatterAsync(id, MatterCapability.RequestSignatures);
        if (denied is not null) return denied;

        var matter = await db.LegalMatters.FindAsync(id);
        if (matter is null) return NotFound(new { message = "Matter not found." });
        if (matter.DataPurgedAtUtc.HasValue)
            return BadRequest(new { message = "Matter data has been purged under POPIA/GDPR." });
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

        var (denied, _) = await AuthorizeMatterAsync(sig.MatterId, MatterCapability.RequestSignatures);
        if (denied is not null) return denied;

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

    // ---- Secure Messaging Opt-In Toggle ----
    [HttpPut("matters/{id:int}/messaging")]
    [RequirePermission(Permissions.PortalUpdate)]
    public async Task<IActionResult> ToggleMessaging(int id, [FromBody] ToggleMessagingRequest request)
    {
        var (denied, caps) = await AuthorizeMatterAsync(id, MatterCapability.ViewMatter);
        if (denied is not null) return denied;
        if (!HasFirmOversight && !caps.CanManageTeam && !caps.CanEditMatter)
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Only Firm Oversight, a Team Manager, or Lead Attorney can toggle secure messaging." });

        var matter = await db.LegalMatters.FindAsync(id);
        if (matter is null) return NotFound(new { message = "Matter not found." });
        if (matter.DataPurgedAtUtc.HasValue)
            return BadRequest(new { message = "Matter data has been purged under POPIA/GDPR." });

        matter.MessagingEnabled = request.Enabled;
        matter.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        await WriteAuditAsync("MATTER_MESSAGING_TOGGLED", "LegalMatter", matter.Id.ToString(), $"{matter.ReferenceNumber}: messagingEnabled={matter.MessagingEnabled}");
        return Ok(new { matter.Id, matter.MessagingEnabled });
    }

    // ---- Messages ----
    [HttpPost("matters/{id:int}/messages")]
    [RequirePermission(Permissions.PortalMessage)]
    public async Task<IActionResult> PostMessage(int id, [FromBody] PostMessageRequest request)
    {
        var (denied, _) = await AuthorizeMatterAsync(id, MatterCapability.MessageClient);
        if (denied is not null) return denied;

        var matter = await db.LegalMatters.FindAsync(id);
        if (matter is null) return NotFound(new { message = "Matter not found." });
        if (matter.DataPurgedAtUtc.HasValue)
            return BadRequest(new { message = "Matter data has been purged under POPIA/GDPR." });
        if (!matter.MessagingEnabled)
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Secure messaging is disabled on this matter. Enable messaging on the matter first." });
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
        var (denied, _) = await AuthorizeMatterAsync(id, MatterCapability.ManageLedger);
        if (denied is not null) return denied;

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

        var (denied, _) = await AuthorizeMatterAsync(entry.MatterId, MatterCapability.ManageLedger);
        if (denied is not null) return denied;

        db.MatterLedgerEntries.Remove(entry);
        await db.SaveChangesAsync();
        return NoContent();
    }

    // ---- Audit Logs (scoped by Ethical Wall) ----
    [HttpGet("audit-logs")]
    [RequirePermission(Permissions.PortalRead)]
    public async Task<IActionResult> GetAuditLogs()
    {
        var query = db.PortalAuditLogs.AsNoTracking().AsQueryable();

        if (!HasFirmOversight)
        {
            var assignedIds = (await GetAssignedMatterIdsAsync()).Select(i => i.ToString()).ToList();
            query = query.Where(l =>
                l.ActorEmail == CurrentEmail ||
                (l.EntityType == "LegalMatter" && assignedIds.Contains(l.EntityId)));
        }

        var logs = await query
            .OrderByDescending(l => l.TimestampUtc)
            .Take(150)
            .ToListAsync();
        return Ok(logs);
    }

    private static object MapTeamAssignment(MatterTeamAssignment a, User u, DateTime now)
    {
        var isRevoked = a.RevokedAtUtc.HasValue;
        var isExpired = !isRevoked && a.AccessExpiresAtUtc.HasValue && a.AccessExpiresAtUtc.Value <= now;
        var isActive = !isRevoked && !isExpired && a.AccessStartsAtUtc <= now;
        return new
        {
            a.Id,
            a.MatterId,
            a.UserId,
            UserName = u.FullName,
            UserEmail = u.Email,
            a.MatterRole,
            a.CanViewDocuments,
            a.CanUploadDocuments,
            a.CanManageFica,
            a.CanRequestSignatures,
            a.CanMessageClient,
            a.CanManageLedger,
            a.CanManageTeam,
            a.AccessStartsAtUtc,
            a.AccessExpiresAtUtc,
            a.AssignedByEmail,
            a.AssignedAtUtc,
            a.RevokedAtUtc,
            a.RevokedByEmail,
            a.Notes,
            IsActive = isActive,
            IsExpired = isExpired
        };
    }

    private static object MapMatterDetail(LegalMatter matter, MatterCapabilities caps)
    {
        var now = DateTime.UtcNow;
        var deposited = matter.LedgerEntries
            .Where(e => e.EntryType is "RetainerDeposit" or "Payment")
            .Sum(e => e.AmountZar);
        var billed = matter.LedgerEntries
            .Where(e => e.EntryType is "FeeBilled" or "Disbursement")
            .Sum(e => e.AmountZar);

        var showDocs = caps.CanViewDocuments;
        var showMessages = caps.CanMessageClient;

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
            matter.LeadAttorneyUserId,
            matter.Summary,
            matter.NextMilestoneTitle,
            matter.NextMilestoneDate,
            matter.MessagingEnabled,
            matter.CreatedAt,
            matter.UpdatedAt,
            MyCapabilities = new
            {
                caps.CanViewDocuments,
                caps.CanUploadDocuments,
                caps.CanManageFica,
                caps.CanRequestSignatures,
                caps.CanMessageClient,
                caps.CanManageLedger,
                caps.CanManageTeam,
                caps.CanEditMatter,
                caps.CanPurge,
                caps.MyRole
            },
            Retention = new
            {
                matter.ResolvedAtUtc,
                matter.BillsSettledAtUtc,
                matter.RetentionDays,
                matter.RetentionExpiresAtUtc,
                matter.RetentionPolicyNote,
                matter.DataPurgedAtUtc,
                matter.DataPurgedByEmail,
                matter.PurgeReason,
                IsPurgeDue = !matter.DataPurgedAtUtc.HasValue && matter.RetentionExpiresAtUtc.HasValue && matter.RetentionExpiresAtUtc.Value <= now
            },
            TeamAssignments = matter.TeamAssignments
                .OrderBy(a => a.RevokedAtUtc.HasValue)
                .ThenByDescending(a => a.AssignedAtUtc)
                .Select(a => MapTeamAssignment(a, a.User, now)),
            Milestones = matter.Milestones
                .OrderByDescending(x => x.EventDate)
                .Select(x => new { x.Id, x.Title, x.Description, x.EventDate, x.IsCompleted, x.IsClientVisible, x.CreatedByEmail, x.CreatedAt }),
            FicaItems = matter.FicaItems
                .OrderBy(x => x.Id)
                .Select(x => new { x.Id, x.RequirementName, x.Status, x.Notes, x.LinkedDocumentId, x.UpdatedAt }),
            Documents = showDocs
                ? matter.Documents
                    .OrderByDescending(x => x.UploadedAt)
                    .Select(x => new { x.Id, x.OriginalFileName, x.ContentType, x.SizeBytes, x.Sha256Hash, x.Category, x.Folder, x.IsClientVisible, x.UploadedByRole, x.UploadedByName, x.UploadedAt })
                    .Cast<object>()
                    .ToList()
                : new List<object>(),
            Signatures = showDocs
                ? matter.Signatures
                    .OrderByDescending(x => x.RequestedAt)
                    .Select(x => new { x.Id, x.Title, x.Status, x.SigningUrl, x.ExternalProvider, x.SourceDocumentId, x.SignedDocumentId, x.VerificationCode, x.SignerIp, x.RequestedByEmail, x.RequestedAt, x.SignedAt })
                    .Cast<object>()
                    .ToList()
                : new List<object>(),
            Messages = showMessages
                ? matter.Messages
                    .OrderBy(x => x.CreatedAt)
                    .Select(x => new { x.Id, x.SenderRole, x.SenderName, x.Body, x.CreatedAt })
                    .Cast<object>()
                    .ToList()
                : new List<object>(),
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
