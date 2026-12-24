using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using CdrAttorneys.Api.Data;
using CdrAttorneys.Api.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace CdrAttorneys.Api.Services;

public class AuthService(IConfiguration config)
{
    private readonly PasswordHasher<User> _hasher = new();
    private readonly byte[] _secretKey = Encoding.UTF8.GetBytes(
        config["Auth:Secret"] ?? "CDR-Attorneys-Local-Dev-Signing-Key-2026-GroundworkWebCompany-!@#");

    public string HashPassword(User user, string password) =>
        _hasher.HashPassword(user, password);

    public bool VerifyPassword(User user, string password)
    {
        var result = _hasher.VerifyHashedPassword(user, user.PasswordHash, password);
        return result is PasswordVerificationResult.Success or PasswordVerificationResult.SuccessRehashNeeded;
    }

    public string CreateToken(User user)
    {
        var payload = new TokenPayload(
            user.Id,
            user.Email,
            DateTimeOffset.UtcNow.AddHours(12).ToUnixTimeSeconds());

        var payloadJson = JsonSerializer.Serialize(payload);
        var payloadB64 = Base64UrlEncode(Encoding.UTF8.GetBytes(payloadJson));
        var sigB64 = Base64UrlEncode(ComputeHmac(payloadB64));
        return $"{payloadB64}.{sigB64}";
    }

    public TokenPayload? ValidateToken(string token)
    {
        var parts = token.Split('.');
        if (parts.Length != 2) return null;

        var expectedSig = Base64UrlEncode(ComputeHmac(parts[0]));
        if (!CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(parts[1]),
                Encoding.UTF8.GetBytes(expectedSig)))
        {
            return null;
        }

        try
        {
            var json = Encoding.UTF8.GetString(Base64UrlDecode(parts[0]));
            var payload = JsonSerializer.Deserialize<TokenPayload>(json);
            if (payload is null) return null;
            if (DateTimeOffset.UtcNow.ToUnixTimeSeconds() > payload.Exp) return null;
            return payload;
        }
        catch
        {
            return null;
        }
    }

    public static async Task<UserAuthContext?> LoadUserContextAsync(AppDbContext db, int userId)
    {
        var user = await db.Users
            .Include(u => u.UserRoles).ThenInclude(ur => ur.Role)
            .Include(u => u.GroupMemberships).ThenInclude(gm => gm.UserGroup)
                .ThenInclude(g => g.GroupRoles).ThenInclude(gr => gr.Role)
            .FirstOrDefaultAsync(u => u.Id == userId);

        if (user is null || !user.IsActive) return null;

        var permissions = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        if (user.IsSuperUser)
        {
            foreach (var p in Permissions.All) permissions.Add(p);
        }
        else
        {
            foreach (var ur in user.UserRoles)
            {
                foreach (var p in ur.Role.Permissions) permissions.Add(p);
            }
            foreach (var gm in user.GroupMemberships)
            {
                foreach (var gr in gm.UserGroup.GroupRoles)
                {
                    foreach (var p in gr.Role.Permissions) permissions.Add(p);
                }
            }
        }

        var directRoles = user.UserRoles.Select(ur => new RoleSummaryDto(ur.Role.Id, ur.Role.Name)).ToList();
        var groups = user.GroupMemberships.Select(gm => new GroupSummaryDto(gm.UserGroup.Id, gm.UserGroup.Name)).ToList();

        return new UserAuthContext(user, permissions, directRoles, groups);
    }

    private byte[] ComputeHmac(string data)
    {
        using var hmac = new HMACSHA256(_secretKey);
        return hmac.ComputeHash(Encoding.UTF8.GetBytes(data));
    }

    private static string Base64UrlEncode(byte[] bytes) =>
        Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private static byte[] Base64UrlDecode(string input)
    {
        var padded = input.Replace('-', '+').Replace('_', '/');
        switch (padded.Length % 4)
        {
            case 2: padded += "=="; break;
            case 3: padded += "="; break;
        }
        return Convert.FromBase64String(padded);
    }
}

public record TokenPayload(int UserId, string Email, long Exp);
public record RoleSummaryDto(int Id, string Name);
public record GroupSummaryDto(int Id, string Name);
public record UserAuthContext(
    User User,
    HashSet<string> Permissions,
    List<RoleSummaryDto> DirectRoles,
    List<GroupSummaryDto> Groups);
