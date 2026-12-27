using System.Threading.RateLimiting;
using CdrAttorneys.Api.Data;
using CdrAttorneys.Api.Middleware;
using CdrAttorneys.Api.Services;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.ResponseCompression;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;

var builder = WebApplication.CreateBuilder(args);

builder.WebHost.ConfigureKestrel(options => options.AddServerHeader = false);

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(ctx =>
    {
        var ip = ctx.Request.Headers["CF-Connecting-IP"].FirstOrDefault()
                 ?? ctx.Connection.RemoteIpAddress?.ToString()
                 ?? "unknown";
        return RateLimitPartition.GetFixedWindowLimiter(
            $"global:{ip}",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 120,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0
            });
    });
    options.AddPolicy("auth", ctx =>
    {
        var ip = ctx.Request.Headers["CF-Connecting-IP"].FirstOrDefault()
                 ?? ctx.Connection.RemoteIpAddress?.ToString()
                 ?? "unknown";
        return RateLimitPartition.GetFixedWindowLimiter(
            $"auth:{ip}",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 5,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0
            });
    });
    options.AddPolicy("public-form", ctx =>
    {
        var ip = ctx.Request.Headers["CF-Connecting-IP"].FirstOrDefault()
                 ?? ctx.Connection.RemoteIpAddress?.ToString()
                 ?? "unknown";
        return RateLimitPartition.GetFixedWindowLimiter(
            $"form:{ip}",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 5,
                Window = TimeSpan.FromMinutes(5),
                QueueLimit = 0
            });
    });
});

builder.Services.AddResponseCompression(options =>
{
    options.EnableForHttps = true;
    options.Providers.Add<BrotliCompressionProvider>();
    options.Providers.Add<GzipCompressionProvider>();
});
builder.Services.AddControllers();
builder.Services.AddSingleton<AuthService>();
builder.Services.AddSingleton<AuthLockoutService>();
builder.Services.AddSingleton<EmailService>();
builder.Services.AddSingleton<VaultEncryptionService>();
builder.Services.AddSingleton<ClamAvScannerService>();
builder.Services.AddSingleton<PdfSigningService>();
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlite(builder.Configuration.GetConnectionString("DefaultConnection")
        ?? "Data Source=cdr_attorneys.db"));

builder.Services.AddCors(options =>
{
    options.AddPolicy("AngularDev", policy =>
        policy.WithOrigins("http://localhost:4200")
              .AllowAnyHeader()
              .AllowAnyMethod());
});

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var authService = scope.ServiceProvider.GetRequiredService<AuthService>();

    // If an older SQLite DB exists without the RBAC tables, recreate it cleanly.
    var canConnect = await db.Database.CanConnectAsync();
    if (canConnect)
    {
        var conn = db.Database.GetDbConnection();
        await conn.OpenAsync();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='Users';";
        var hasUsersTable = Convert.ToInt32(await cmd.ExecuteScalarAsync()) > 0;
        await conn.CloseAsync();
        if (!hasUsersTable)
        {
            await db.Database.EnsureDeletedAsync();
        }
    }

    await db.Database.EnsureCreatedAsync();
    await EnsurePortalTablesAsync(db);
    await DbInitializer.SeedAsync(db, authService);
}

var forwardedHeadersOptions = new ForwardedHeadersOptions
{
    ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto
};
forwardedHeadersOptions.KnownIPNetworks.Clear();
forwardedHeadersOptions.KnownProxies.Clear();
app.UseForwardedHeaders(forwardedHeadersOptions);
app.UseMiddleware<SecurityHeadersMiddleware>();
app.UseRateLimiter();
app.UseResponseCompression();
app.UseCors("AngularDev");
app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = ctx =>
    {
        var name = ctx.File.Name;
        if (System.Text.RegularExpressions.Regex.IsMatch(name, @"-[A-Za-z0-9]{8}\.(js|css)$"))
        {
            ctx.Context.Response.Headers.CacheControl = "public, max-age=31536000, immutable";
        }
        else if (name.EndsWith(".png", StringComparison.OrdinalIgnoreCase) ||
                 name.EndsWith(".jpg", StringComparison.OrdinalIgnoreCase) ||
                 name.EndsWith(".webp", StringComparison.OrdinalIgnoreCase) ||
                 name.EndsWith(".ico", StringComparison.OrdinalIgnoreCase))
        {
            ctx.Context.Response.Headers.CacheControl = "public, max-age=86400";
        }
    }
});
var uploadsDir = Path.Combine(app.Environment.ContentRootPath, "data", "uploads");
Directory.CreateDirectory(uploadsDir);
app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new PhysicalFileProvider(uploadsDir),
    RequestPath = "/uploads",
    OnPrepareResponse = ctx =>
    {
        ctx.Context.Response.Headers.CacheControl = "public, max-age=31536000, immutable";
    }
});
app.MapControllers();
app.UseMiddleware<SpaSeoMiddleware>();

app.Run();

static async Task EnsurePortalTablesAsync(AppDbContext db)
{
    var statements = new[]
    {
        """
        CREATE TABLE IF NOT EXISTS "PortalClients" (
            "Id" INTEGER NOT NULL CONSTRAINT "PK_PortalClients" PRIMARY KEY AUTOINCREMENT,
            "FullName" TEXT NOT NULL,
            "CompanyName" TEXT NOT NULL,
            "Email" TEXT NOT NULL,
            "Phone" TEXT NOT NULL,
            "IdOrRegNumber" TEXT NOT NULL,
            "ClientType" TEXT NOT NULL,
            "PasswordHash" TEXT NOT NULL,
            "MustChangePassword" INTEGER NOT NULL,
            "IsActive" INTEGER NOT NULL,
            "NextcloudFolderUrl" TEXT NOT NULL,
            "CreatedAt" TEXT NOT NULL,
            "LastLoginAt" TEXT NULL,
            "CreatedByEmail" TEXT NOT NULL
        );
        """,
        """CREATE UNIQUE INDEX IF NOT EXISTS "IX_PortalClients_Email" ON "PortalClients" ("Email");""",
        """
        CREATE TABLE IF NOT EXISTS "LegalMatters" (
            "Id" INTEGER NOT NULL CONSTRAINT "PK_LegalMatters" PRIMARY KEY AUTOINCREMENT,
            "ReferenceNumber" TEXT NOT NULL,
            "ClientId" INTEGER NOT NULL,
            "Title" TEXT NOT NULL,
            "PracticeArea" TEXT NOT NULL,
            "Status" TEXT NOT NULL,
            "ProgressPercent" INTEGER NOT NULL,
            "LeadAttorney" TEXT NOT NULL,
            "Summary" TEXT NOT NULL,
            "NextMilestoneTitle" TEXT NOT NULL,
            "NextMilestoneDate" TEXT NULL,
            "CreatedAt" TEXT NOT NULL,
            "UpdatedAt" TEXT NOT NULL,
            CONSTRAINT "FK_LegalMatters_PortalClients_ClientId" FOREIGN KEY ("ClientId") REFERENCES "PortalClients" ("Id") ON DELETE CASCADE
        );
        """,
        """CREATE UNIQUE INDEX IF NOT EXISTS "IX_LegalMatters_ReferenceNumber" ON "LegalMatters" ("ReferenceNumber");""",
        """
        CREATE TABLE IF NOT EXISTS "MatterTeamAssignments" (
            "Id" INTEGER NOT NULL CONSTRAINT "PK_MatterTeamAssignments" PRIMARY KEY AUTOINCREMENT,
            "MatterId" INTEGER NOT NULL,
            "UserId" INTEGER NOT NULL,
            "MatterRole" TEXT NOT NULL,
            "CanViewDocuments" INTEGER NOT NULL,
            "CanUploadDocuments" INTEGER NOT NULL,
            "CanManageFica" INTEGER NOT NULL,
            "CanRequestSignatures" INTEGER NOT NULL,
            "CanMessageClient" INTEGER NOT NULL,
            "CanManageLedger" INTEGER NOT NULL,
            "CanManageTeam" INTEGER NOT NULL,
            "AccessStartsAtUtc" TEXT NOT NULL,
            "AccessExpiresAtUtc" TEXT NULL,
            "AssignedByEmail" TEXT NOT NULL,
            "AssignedAtUtc" TEXT NOT NULL,
            "RevokedAtUtc" TEXT NULL,
            "RevokedByEmail" TEXT NOT NULL DEFAULT '',
            "Notes" TEXT NOT NULL DEFAULT '',
            CONSTRAINT "FK_MatterTeamAssignments_LegalMatters_MatterId" FOREIGN KEY ("MatterId") REFERENCES "LegalMatters" ("Id") ON DELETE CASCADE,
            CONSTRAINT "FK_MatterTeamAssignments_Users_UserId" FOREIGN KEY ("UserId") REFERENCES "Users" ("Id") ON DELETE CASCADE
        );
        """,
        """CREATE INDEX IF NOT EXISTS "IX_MatterTeamAssignments_MatterId_UserId" ON "MatterTeamAssignments" ("MatterId", "UserId");""",
        """
        CREATE TABLE IF NOT EXISTS "MatterMilestones" (
            "Id" INTEGER NOT NULL CONSTRAINT "PK_MatterMilestones" PRIMARY KEY AUTOINCREMENT,
            "MatterId" INTEGER NOT NULL,
            "Title" TEXT NOT NULL,
            "Description" TEXT NOT NULL,
            "EventDate" TEXT NOT NULL,
            "IsCompleted" INTEGER NOT NULL,
            "IsClientVisible" INTEGER NOT NULL,
            "CreatedByEmail" TEXT NOT NULL,
            "CreatedAt" TEXT NOT NULL,
            CONSTRAINT "FK_MatterMilestones_LegalMatters_MatterId" FOREIGN KEY ("MatterId") REFERENCES "LegalMatters" ("Id") ON DELETE CASCADE
        );
        """,
        """
        CREATE TABLE IF NOT EXISTS "MatterFicaItems" (
            "Id" INTEGER NOT NULL CONSTRAINT "PK_MatterFicaItems" PRIMARY KEY AUTOINCREMENT,
            "MatterId" INTEGER NOT NULL,
            "RequirementName" TEXT NOT NULL,
            "Status" TEXT NOT NULL,
            "Notes" TEXT NOT NULL,
            "LinkedDocumentId" INTEGER NULL,
            "UpdatedAt" TEXT NOT NULL,
            CONSTRAINT "FK_MatterFicaItems_LegalMatters_MatterId" FOREIGN KEY ("MatterId") REFERENCES "LegalMatters" ("Id") ON DELETE CASCADE
        );
        """,
        """
        CREATE TABLE IF NOT EXISTS "EncryptedDocuments" (
            "Id" INTEGER NOT NULL CONSTRAINT "PK_EncryptedDocuments" PRIMARY KEY AUTOINCREMENT,
            "MatterId" INTEGER NOT NULL,
            "OriginalFileName" TEXT NOT NULL,
            "StoredFileName" TEXT NOT NULL,
            "ContentType" TEXT NOT NULL,
            "SizeBytes" INTEGER NOT NULL,
            "Sha256Hash" TEXT NOT NULL,
            "EncryptionNonceBase64" TEXT NOT NULL,
            "EncryptionTagBase64" TEXT NOT NULL,
            "Category" TEXT NOT NULL,
            "IsClientVisible" INTEGER NOT NULL,
            "UploadedByRole" TEXT NOT NULL,
            "UploadedByName" TEXT NOT NULL,
            "UploadedAt" TEXT NOT NULL,
            CONSTRAINT "FK_EncryptedDocuments_LegalMatters_MatterId" FOREIGN KEY ("MatterId") REFERENCES "LegalMatters" ("Id") ON DELETE CASCADE
        );
        """,
        """
        CREATE TABLE IF NOT EXISTS "SignatureRequests" (
            "Id" INTEGER NOT NULL CONSTRAINT "PK_SignatureRequests" PRIMARY KEY AUTOINCREMENT,
            "MatterId" INTEGER NOT NULL,
            "Title" TEXT NOT NULL,
            "Status" TEXT NOT NULL,
            "SigningUrl" TEXT NOT NULL,
            "ExternalProvider" TEXT NOT NULL,
            "RequestedByEmail" TEXT NOT NULL,
            "RequestedAt" TEXT NOT NULL,
            "SignedAt" TEXT NULL,
            CONSTRAINT "FK_SignatureRequests_LegalMatters_MatterId" FOREIGN KEY ("MatterId") REFERENCES "LegalMatters" ("Id") ON DELETE CASCADE
        );
        """,
        """
        CREATE TABLE IF NOT EXISTS "MatterMessages" (
            "Id" INTEGER NOT NULL CONSTRAINT "PK_MatterMessages" PRIMARY KEY AUTOINCREMENT,
            "MatterId" INTEGER NOT NULL,
            "SenderRole" TEXT NOT NULL,
            "SenderName" TEXT NOT NULL,
            "Body" TEXT NOT NULL,
            "CreatedAt" TEXT NOT NULL,
            CONSTRAINT "FK_MatterMessages_LegalMatters_MatterId" FOREIGN KEY ("MatterId") REFERENCES "LegalMatters" ("Id") ON DELETE CASCADE
        );
        """,
        """
        CREATE TABLE IF NOT EXISTS "MatterLedgerEntries" (
            "Id" INTEGER NOT NULL CONSTRAINT "PK_MatterLedgerEntries" PRIMARY KEY AUTOINCREMENT,
            "MatterId" INTEGER NOT NULL,
            "EntryType" TEXT NOT NULL,
            "Description" TEXT NOT NULL,
            "AmountZar" REAL NOT NULL,
            "EntryDate" TEXT NOT NULL,
            "Reference" TEXT NOT NULL,
            "CreatedAt" TEXT NOT NULL,
            CONSTRAINT "FK_MatterLedgerEntries_LegalMatters_MatterId" FOREIGN KEY ("MatterId") REFERENCES "LegalMatters" ("Id") ON DELETE CASCADE
        );
        """,
        """
        CREATE TABLE IF NOT EXISTS "PortalAuditLogs" (
            "Id" INTEGER NOT NULL CONSTRAINT "PK_PortalAuditLogs" PRIMARY KEY AUTOINCREMENT,
            "TimestampUtc" TEXT NOT NULL,
            "ActorType" TEXT NOT NULL,
            "ActorEmail" TEXT NOT NULL,
            "Action" TEXT NOT NULL,
            "EntityType" TEXT NOT NULL,
            "EntityId" TEXT NOT NULL,
            "Details" TEXT NOT NULL,
            "IpAddress" TEXT NOT NULL
        );
        """,
        """
        CREATE TABLE IF NOT EXISTS "VaultShareLinks" (
            "Id" INTEGER NOT NULL CONSTRAINT "PK_VaultShareLinks" PRIMARY KEY AUTOINCREMENT,
            "DocumentId" INTEGER NOT NULL,
            "Token" TEXT NOT NULL,
            "RecipientLabel" TEXT NOT NULL,
            "PasswordHash" TEXT NOT NULL,
            "ExpiresAtUtc" TEXT NOT NULL,
            "MaxDownloads" INTEGER NOT NULL,
            "DownloadCount" INTEGER NOT NULL,
            "IsRevoked" INTEGER NOT NULL,
            "CreatedByEmail" TEXT NOT NULL,
            "CreatedAtUtc" TEXT NOT NULL,
            CONSTRAINT "FK_VaultShareLinks_EncryptedDocuments_DocumentId" FOREIGN KEY ("DocumentId") REFERENCES "EncryptedDocuments" ("Id") ON DELETE CASCADE
        );
        """,
        """CREATE UNIQUE INDEX IF NOT EXISTS "IX_VaultShareLinks_Token" ON "VaultShareLinks" ("Token");""",
        """
        CREATE TABLE IF NOT EXISTS "BenchmarkRuns" (
            "Id" INTEGER NOT NULL CONSTRAINT "PK_BenchmarkRuns" PRIMARY KEY AUTOINCREMENT,
            "CommitSha" TEXT NOT NULL,
            "Branch" TEXT NOT NULL,
            "Environment" TEXT NOT NULL,
            "RecordedAtUtc" TEXT NOT NULL,
            "Status" TEXT NOT NULL,
            "Notes" TEXT NOT NULL
        );
        """,
        """
        CREATE TABLE IF NOT EXISTS "BenchmarkMetrics" (
            "Id" INTEGER NOT NULL CONSTRAINT "PK_BenchmarkMetrics" PRIMARY KEY AUTOINCREMENT,
            "RunId" INTEGER NOT NULL,
            "Category" TEXT NOT NULL,
            "MetricName" TEXT NOT NULL,
            "Value" REAL NOT NULL,
            "Unit" TEXT NOT NULL,
            "BaselineValue" REAL NULL,
            "DeltaPct" REAL NULL,
            "Passed" INTEGER NOT NULL,
            CONSTRAINT "FK_BenchmarkMetrics_BenchmarkRuns_RunId" FOREIGN KEY ("RunId") REFERENCES "BenchmarkRuns" ("Id") ON DELETE CASCADE
        );
        """
    };

    foreach (var sql in statements)
    {
        await db.Database.ExecuteSqlRawAsync(sql);
    }

    var columnMigrations = new (string Table, string Column, string Definition)[]
    {
        ("Users", "TokenVersion", "INTEGER NOT NULL DEFAULT 1"),
        ("PortalClients", "TokenVersion", "INTEGER NOT NULL DEFAULT 1"),
        ("PortalClients", "TotpSecretEncrypted", "TEXT NOT NULL DEFAULT ''"),
        ("PortalClients", "TotpEnabled", "INTEGER NOT NULL DEFAULT 0"),
        ("EncryptedDocuments", "Folder", "TEXT NOT NULL DEFAULT 'General'"),
        ("SignatureRequests", "SourceDocumentId", "INTEGER NULL"),
        ("SignatureRequests", "SignedDocumentId", "INTEGER NULL"),
        ("SignatureRequests", "SignerIp", "TEXT NOT NULL DEFAULT ''"),
        ("SignatureRequests", "VerificationCode", "TEXT NOT NULL DEFAULT ''"),
        ("LegalMatters", "LeadAttorneyUserId", "INTEGER NULL"),
        ("LegalMatters", "ResolvedAtUtc", "TEXT NULL"),
        ("LegalMatters", "BillsSettledAtUtc", "TEXT NULL"),
        ("LegalMatters", "RetentionDays", "INTEGER NOT NULL DEFAULT 1825"),
        ("LegalMatters", "RetentionExpiresAtUtc", "TEXT NULL"),
        ("LegalMatters", "RetentionPolicyNote", "TEXT NOT NULL DEFAULT 'POPIA s14 / UK GDPR Art 5(1)(e) — statutory retention period after resolution & bill settlement'"),
        ("LegalMatters", "DataPurgedAtUtc", "TEXT NULL"),
        ("LegalMatters", "DataPurgedByEmail", "TEXT NOT NULL DEFAULT ''"),
        ("LegalMatters", "PurgeReason", "TEXT NOT NULL DEFAULT ''"),
        ("LegalMatters", "MessagingEnabled", "INTEGER NOT NULL DEFAULT 0")
    };

    var conn = db.Database.GetDbConnection();
    await conn.OpenAsync();
    try
    {
        foreach (var (table, column, definition) in columnMigrations)
        {
            var exists = false;
            await using (var cmd = conn.CreateCommand())
            {
                cmd.CommandText = $"PRAGMA table_info(\"{table}\");";
                await using var reader = await cmd.ExecuteReaderAsync();
                while (await reader.ReadAsync())
                {
                    if (string.Equals(reader.GetString(1), column, StringComparison.OrdinalIgnoreCase))
                    {
                        exists = true;
                        break;
                    }
                }
            }
            if (!exists)
            {
                await using var alter = conn.CreateCommand();
                alter.CommandText = $"ALTER TABLE \"{table}\" ADD COLUMN \"{column}\" {definition};";
                await alter.ExecuteNonQueryAsync();
            }
        }
    }
    finally
    {
        await conn.CloseAsync();
    }
}
