using System.Text.Json;
using CdrAttorneys.Api.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;

namespace CdrAttorneys.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<PracticeArea> PracticeAreas => Set<PracticeArea>();
    public DbSet<Article> Articles => Set<Article>();
    public DbSet<Enquiry> Enquiries => Set<Enquiry>();
    public DbSet<Subscription> Subscriptions => Set<Subscription>();
    public DbSet<User> Users => Set<User>();
    public DbSet<Role> Roles => Set<Role>();
    public DbSet<UserRole> UserRoles => Set<UserRole>();
    public DbSet<UserGroup> UserGroups => Set<UserGroup>();
    public DbSet<UserGroupMember> UserGroupMembers => Set<UserGroupMember>();
    public DbSet<GroupRole> GroupRoles => Set<GroupRole>();
    public DbSet<SiteContent> SiteContents => Set<SiteContent>();
    public DbSet<PasswordResetToken> PasswordResetTokens => Set<PasswordResetToken>();
    public DbSet<PortalClient> PortalClients => Set<PortalClient>();
    public DbSet<LegalMatter> LegalMatters => Set<LegalMatter>();
    public DbSet<MatterTeamAssignment> MatterTeamAssignments => Set<MatterTeamAssignment>();
    public DbSet<MatterMilestone> MatterMilestones => Set<MatterMilestone>();
    public DbSet<MatterFicaItem> MatterFicaItems => Set<MatterFicaItem>();
    public DbSet<EncryptedDocument> EncryptedDocuments => Set<EncryptedDocument>();
    public DbSet<VaultShareLink> VaultShareLinks => Set<VaultShareLink>();
    public DbSet<SignatureRequest> SignatureRequests => Set<SignatureRequest>();
    public DbSet<MatterMessage> MatterMessages => Set<MatterMessage>();
    public DbSet<MatterLedgerEntry> MatterLedgerEntries => Set<MatterLedgerEntry>();
    public DbSet<PortalAuditLog> PortalAuditLogs => Set<PortalAuditLog>();
    public DbSet<BenchmarkRun> BenchmarkRuns => Set<BenchmarkRun>();
    public DbSet<BenchmarkMetric> BenchmarkMetrics => Set<BenchmarkMetric>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        var listComparer = new ValueComparer<List<string>>(
            (c1, c2) => c1 != null && c2 != null && c1.SequenceEqual(c2),
            c => c.Aggregate(0, (a, v) => HashCode.Combine(a, v.GetHashCode())),
            c => c.ToList());

        modelBuilder.Entity<PracticeArea>(entity =>
        {
            entity.HasIndex(e => e.Slug).IsUnique();
            entity.Property(e => e.Services)
                .HasConversion(
                    v => JsonSerializer.Serialize(v, (JsonSerializerOptions?)null),
                    v => JsonSerializer.Deserialize<List<string>>(v, (JsonSerializerOptions?)null) ?? new List<string>())
                .Metadata.SetValueComparer(listComparer);
        });

        modelBuilder.Entity<Article>(entity =>
        {
            entity.HasIndex(e => e.Slug).IsUnique();
        });

        modelBuilder.Entity<Enquiry>(entity =>
        {
            entity.HasIndex(e => e.ReferenceNumber).IsUnique();
        });

        modelBuilder.Entity<Subscription>(entity =>
        {
            entity.HasIndex(e => e.Email).IsUnique();
        });

        modelBuilder.Entity<User>(entity =>
        {
            entity.HasIndex(e => e.Email).IsUnique();
        });

        modelBuilder.Entity<Role>(entity =>
        {
            entity.HasIndex(e => e.Name).IsUnique();
            entity.Property(e => e.Permissions)
                .HasConversion(
                    v => JsonSerializer.Serialize(v, (JsonSerializerOptions?)null),
                    v => JsonSerializer.Deserialize<List<string>>(v, (JsonSerializerOptions?)null) ?? new List<string>())
                .Metadata.SetValueComparer(listComparer);
        });

        modelBuilder.Entity<UserRole>(entity =>
        {
            entity.HasKey(ur => new { ur.UserId, ur.RoleId });
            entity.HasOne(ur => ur.User)
                .WithMany(u => u.UserRoles)
                .HasForeignKey(ur => ur.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(ur => ur.Role)
                .WithMany(r => r.UserRoles)
                .HasForeignKey(ur => ur.RoleId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<UserGroup>(entity =>
        {
            entity.HasIndex(e => e.Name).IsUnique();
        });

        modelBuilder.Entity<UserGroupMember>(entity =>
        {
            entity.HasKey(m => new { m.UserGroupId, m.UserId });
            entity.HasOne(m => m.UserGroup)
                .WithMany(g => g.Members)
                .HasForeignKey(m => m.UserGroupId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(m => m.User)
                .WithMany(u => u.GroupMemberships)
                .HasForeignKey(m => m.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<GroupRole>(entity =>
        {
            entity.HasKey(gr => new { gr.UserGroupId, gr.RoleId });
            entity.HasOne(gr => gr.UserGroup)
                .WithMany(g => g.GroupRoles)
                .HasForeignKey(gr => gr.UserGroupId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(gr => gr.Role)
                .WithMany(r => r.GroupRoles)
                .HasForeignKey(gr => gr.RoleId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<SiteContent>(entity =>
        {
            entity.HasIndex(e => e.Key).IsUnique();
        });

        modelBuilder.Entity<PortalClient>(entity =>
        {
            entity.HasIndex(e => e.Email).IsUnique();
        });

        modelBuilder.Entity<LegalMatter>(entity =>
        {
            entity.HasIndex(e => e.ReferenceNumber).IsUnique();
            entity.HasOne(m => m.Client)
                .WithMany(c => c.Matters)
                .HasForeignKey(m => m.ClientId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(m => m.LeadAttorneyUser)
                .WithMany()
                .HasForeignKey(m => m.LeadAttorneyUserId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<MatterTeamAssignment>(entity =>
        {
            entity.HasIndex(e => new { e.MatterId, e.UserId });
            entity.HasOne(x => x.Matter)
                .WithMany(m => m.TeamAssignments)
                .HasForeignKey(x => x.MatterId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.User)
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<MatterMilestone>(entity =>
        {
            entity.HasOne(x => x.Matter).WithMany(m => m.Milestones).HasForeignKey(x => x.MatterId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<MatterFicaItem>(entity =>
        {
            entity.HasOne(x => x.Matter).WithMany(m => m.FicaItems).HasForeignKey(x => x.MatterId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<EncryptedDocument>(entity =>
        {
            entity.HasOne(x => x.Matter).WithMany(m => m.Documents).HasForeignKey(x => x.MatterId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<VaultShareLink>(entity =>
        {
            entity.HasIndex(e => e.Token).IsUnique();
            entity.HasOne(x => x.Document).WithMany().HasForeignKey(x => x.DocumentId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<SignatureRequest>(entity =>
        {
            entity.HasOne(x => x.Matter).WithMany(m => m.Signatures).HasForeignKey(x => x.MatterId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<MatterMessage>(entity =>
        {
            entity.HasOne(x => x.Matter).WithMany(m => m.Messages).HasForeignKey(x => x.MatterId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<MatterLedgerEntry>(entity =>
        {
            entity.HasOne(x => x.Matter).WithMany(m => m.LedgerEntries).HasForeignKey(x => x.MatterId).OnDelete(DeleteBehavior.Cascade);
            entity.Property(x => x.AmountZar).HasConversion<double>();
        });

        modelBuilder.Entity<BenchmarkMetric>(entity =>
        {
            entity.HasOne(x => x.Run).WithMany(r => r.Metrics).HasForeignKey(x => x.RunId).OnDelete(DeleteBehavior.Cascade);
        });
    }
}
