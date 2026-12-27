namespace CdrAttorneys.Api.Models;

public class PortalClient
{
    public int Id { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string CompanyName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public string IdOrRegNumber { get; set; } = string.Empty;
    public string ClientType { get; set; } = "Individual"; // Individual | Corporate
    public string PasswordHash { get; set; } = string.Empty;
    public bool MustChangePassword { get; set; } = true;
    public bool IsActive { get; set; } = true;
    public int TokenVersion { get; set; } = 1;
    public string TotpSecretEncrypted { get; set; } = string.Empty;
    public bool TotpEnabled { get; set; } = false;
    public string NextcloudFolderUrl { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? LastLoginAt { get; set; }
    public string CreatedByEmail { get; set; } = string.Empty;

    public List<LegalMatter> Matters { get; set; } = [];
}

public class LegalMatter
{
    public int Id { get; set; }
    public string ReferenceNumber { get; set; } = string.Empty;
    public int ClientId { get; set; }
    public PortalClient Client { get; set; } = null!;
    public string Title { get; set; } = string.Empty;
    public string PracticeArea { get; set; } = string.Empty;
    public string Status { get; set; } = "Onboarding & FICA";
    public int ProgressPercent { get; set; } = 10;
    public string LeadAttorney { get; set; } = string.Empty;
    public int? LeadAttorneyUserId { get; set; }
    public User? LeadAttorneyUser { get; set; }
    public string Summary { get; set; } = string.Empty;
    public string NextMilestoneTitle { get; set; } = string.Empty;
    public DateTime? NextMilestoneDate { get; set; }
    public bool MessagingEnabled { get; set; } = false;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    // POPIA s14 / UK GDPR Art 5(1)(e) retention & erasure lifecycle
    public DateTime? ResolvedAtUtc { get; set; }
    public DateTime? BillsSettledAtUtc { get; set; }
    public int RetentionDays { get; set; } = 1825;
    public DateTime? RetentionExpiresAtUtc { get; set; }
    public string RetentionPolicyNote { get; set; } = "POPIA s14 / UK GDPR Art 5(1)(e) — statutory retention period after resolution & bill settlement";
    public DateTime? DataPurgedAtUtc { get; set; }
    public string DataPurgedByEmail { get; set; } = string.Empty;
    public string PurgeReason { get; set; } = string.Empty;

    public List<MatterTeamAssignment> TeamAssignments { get; set; } = [];
    public List<MatterMilestone> Milestones { get; set; } = [];
    public List<MatterFicaItem> FicaItems { get; set; } = [];
    public List<EncryptedDocument> Documents { get; set; } = [];
    public List<SignatureRequest> Signatures { get; set; } = [];
    public List<MatterMessage> Messages { get; set; } = [];
    public List<MatterLedgerEntry> LedgerEntries { get; set; } = [];
}

public class MatterTeamAssignment
{
    public int Id { get; set; }
    public int MatterId { get; set; }
    public LegalMatter Matter { get; set; } = null!;
    public int UserId { get; set; }
    public User User { get; set; } = null!;
    public string MatterRole { get; set; } = "Paralegal"; // Lead Attorney | Co-Chair / Co-Counsel | Paralegal | Candidate Attorney | Billing Clerk | Read-Only Observer
    public bool CanViewDocuments { get; set; }
    public bool CanUploadDocuments { get; set; }
    public bool CanManageFica { get; set; }
    public bool CanRequestSignatures { get; set; }
    public bool CanMessageClient { get; set; }
    public bool CanManageLedger { get; set; }
    public bool CanManageTeam { get; set; }
    public DateTime AccessStartsAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? AccessExpiresAtUtc { get; set; }
    public string AssignedByEmail { get; set; } = string.Empty;
    public DateTime AssignedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? RevokedAtUtc { get; set; }
    public string RevokedByEmail { get; set; } = string.Empty;
    public string Notes { get; set; } = string.Empty;
}

public class MatterMilestone
{
    public int Id { get; set; }
    public int MatterId { get; set; }
    public LegalMatter Matter { get; set; } = null!;
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public DateTime EventDate { get; set; } = DateTime.UtcNow;
    public bool IsCompleted { get; set; }
    public bool IsClientVisible { get; set; } = true;
    public string CreatedByEmail { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class MatterFicaItem
{
    public int Id { get; set; }
    public int MatterId { get; set; }
    public LegalMatter Matter { get; set; } = null!;
    public string RequirementName { get; set; } = string.Empty;
    public string Status { get; set; } = "Pending"; // Pending | Submitted | Verified | ActionRequired
    public string Notes { get; set; } = string.Empty;
    public int? LinkedDocumentId { get; set; }
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class EncryptedDocument
{
    public int Id { get; set; }
    public int MatterId { get; set; }
    public LegalMatter Matter { get; set; } = null!;
    public string OriginalFileName { get; set; } = string.Empty;
    public string StoredFileName { get; set; } = string.Empty;
    public string ContentType { get; set; } = "application/octet-stream";
    public long SizeBytes { get; set; }
    public string Sha256Hash { get; set; } = string.Empty;
    public string EncryptionNonceBase64 { get; set; } = string.Empty;
    public string EncryptionTagBase64 { get; set; } = string.Empty;
    public string Category { get; set; } = "General";
    public string Folder { get; set; } = "General";
    public bool IsClientVisible { get; set; } = true;
    public string UploadedByRole { get; set; } = "Attorney"; // Attorney | Client
    public string UploadedByName { get; set; } = string.Empty;
    public DateTime UploadedAt { get; set; } = DateTime.UtcNow;
}

public class SignatureRequest
{
    public int Id { get; set; }
    public int MatterId { get; set; }
    public LegalMatter Matter { get; set; } = null!;
    public string Title { get; set; } = string.Empty;
    public string Status { get; set; } = "Pending"; // Pending | Viewed | Signed | Declined
    public string SigningUrl { get; set; } = string.Empty;
    public string ExternalProvider { get; set; } = "Groundwork E-Sign (ECTA)";
    public int? SourceDocumentId { get; set; }
    public int? SignedDocumentId { get; set; }
    public string SignerIp { get; set; } = string.Empty;
    public string VerificationCode { get; set; } = string.Empty;
    public string RequestedByEmail { get; set; } = string.Empty;
    public DateTime RequestedAt { get; set; } = DateTime.UtcNow;
    public DateTime? SignedAt { get; set; }
}

public class VaultShareLink
{
    public int Id { get; set; }
    public int DocumentId { get; set; }
    public EncryptedDocument Document { get; set; } = null!;
    public string Token { get; set; } = string.Empty;
    public string RecipientLabel { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public DateTime ExpiresAtUtc { get; set; }
    public int MaxDownloads { get; set; } = 5;
    public int DownloadCount { get; set; }
    public bool IsRevoked { get; set; }
    public string CreatedByEmail { get; set; } = string.Empty;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class MatterMessage
{
    public int Id { get; set; }
    public int MatterId { get; set; }
    public LegalMatter Matter { get; set; } = null!;
    public string SenderRole { get; set; } = "Attorney"; // Attorney | Client
    public string SenderName { get; set; } = string.Empty;
    public string Body { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class MatterLedgerEntry
{
    public int Id { get; set; }
    public int MatterId { get; set; }
    public LegalMatter Matter { get; set; } = null!;
    public string EntryType { get; set; } = "RetainerDeposit"; // RetainerDeposit | FeeBilled | Disbursement | Payment
    public string Description { get; set; } = string.Empty;
    public decimal AmountZar { get; set; }
    public DateTime EntryDate { get; set; } = DateTime.UtcNow;
    public string Reference { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class PortalAuditLog
{
    public int Id { get; set; }
    public DateTime TimestampUtc { get; set; } = DateTime.UtcNow;
    public string ActorType { get; set; } = string.Empty; // Admin | Client | System
    public string ActorEmail { get; set; } = string.Empty;
    public string Action { get; set; } = string.Empty;
    public string EntityType { get; set; } = string.Empty;
    public string EntityId { get; set; } = string.Empty;
    public string Details { get; set; } = string.Empty;
    public string IpAddress { get; set; } = string.Empty;
}

public class BenchmarkRun
{
    public int Id { get; set; }
    public string CommitSha { get; set; } = string.Empty;
    public string Branch { get; set; } = string.Empty;
    public string Environment { get; set; } = "staging";
    public DateTime RecordedAtUtc { get; set; } = DateTime.UtcNow;
    public string Status { get; set; } = "pass"; // pass | regressed
    public string Notes { get; set; } = string.Empty;

    public List<BenchmarkMetric> Metrics { get; set; } = [];
}

public class BenchmarkMetric
{
    public int Id { get; set; }
    public int RunId { get; set; }
    public BenchmarkRun Run { get; set; } = null!;
    public string Category { get; set; } = string.Empty; // bundle | assets | latency | lighthouse | dependencies
    public string MetricName { get; set; } = string.Empty;
    public double Value { get; set; }
    public string Unit { get; set; } = string.Empty;
    public double? BaselineValue { get; set; }
    public double? DeltaPct { get; set; }
    public bool Passed { get; set; } = true;
}
