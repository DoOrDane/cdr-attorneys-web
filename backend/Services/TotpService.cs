using System.Security.Cryptography;
using System.Text;

namespace CdrAttorneys.Api.Services;

public static class TotpService
{
    private const string Base32Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

    public static string GenerateSecretBase32(int byteLength = 20)
    {
        var bytes = RandomNumberGenerator.GetBytes(byteLength);
        return ToBase32(bytes);
    }

    public static string BuildOtpAuthUri(string email, string secretBase32, string issuer = "De Rose Attorneys")
    {
        var label = Uri.EscapeDataString($"{issuer}:{email}");
        var encIssuer = Uri.EscapeDataString(issuer);
        return $"otpauth://totp/{label}?secret={secretBase32}&issuer={encIssuer}&digits=6&period=30";
    }

    public static string ComputeCode(string secretBase32, long timeStep)
    {
        var key = FromBase32(secretBase32);
        var counterBytes = BitConverter.GetBytes(timeStep);
        if (BitConverter.IsLittleEndian) Array.Reverse(counterBytes);

        using var hmac = new HMACSHA1(key);
        var hash = hmac.ComputeHash(counterBytes);
        var offset = hash[^1] & 0x0F;
        var binary =
            ((hash[offset] & 0x7F) << 24) |
            ((hash[offset + 1] & 0xFF) << 16) |
            ((hash[offset + 2] & 0xFF) << 8) |
            (hash[offset + 3] & 0xFF);
        return (binary % 1_000_000).ToString("D6");
    }

    public static bool VerifyCode(string secretBase32, string? code, int allowedDriftSteps = 1)
    {
        if (string.IsNullOrWhiteSpace(secretBase32) || string.IsNullOrWhiteSpace(code)) return false;
        var normalized = code.Replace(" ", "").Trim();
        if (normalized.Length != 6 || !normalized.All(char.IsDigit)) return false;

        var currentStep = DateTimeOffset.UtcNow.ToUnixTimeSeconds() / 30;
        var providedBytes = Encoding.ASCII.GetBytes(normalized);

        for (long delta = -allowedDriftSteps; delta <= allowedDriftSteps; delta++)
        {
            var expected = ComputeCode(secretBase32, currentStep + delta);
            if (CryptographicOperations.FixedTimeEquals(providedBytes, Encoding.ASCII.GetBytes(expected)))
            {
                return true;
            }
        }
        return false;
    }

    private static string ToBase32(byte[] data)
    {
        var sb = new StringBuilder();
        int buffer = data[0];
        int next = 1;
        int bitsLeft = 8;
        while (bitsLeft > 0 || next < data.Length)
        {
            if (bitsLeft < 5)
            {
                if (next < data.Length)
                {
                    buffer <<= 8;
                    buffer |= data[next++] & 0xFF;
                    bitsLeft += 8;
                }
                else
                {
                    int pad = 5 - bitsLeft;
                    buffer <<= pad;
                    bitsLeft += pad;
                }
            }
            int idx = (buffer >> (bitsLeft - 5)) & 0x1F;
            bitsLeft -= 5;
            sb.Append(Base32Alphabet[idx]);
        }
        return sb.ToString();
    }

    private static byte[] FromBase32(string base32)
    {
        var cleaned = base32.Trim().Replace(" ", "").TrimEnd('=').ToUpperInvariant();
        var output = new List<byte>(cleaned.Length * 5 / 8);
        int buffer = 0;
        int bitsLeft = 0;
        foreach (var c in cleaned)
        {
            var val = Base32Alphabet.IndexOf(c);
            if (val < 0) continue;
            buffer = (buffer << 5) | val;
            bitsLeft += 5;
            if (bitsLeft >= 8)
            {
                output.Add((byte)((buffer >> (bitsLeft - 8)) & 0xFF));
                bitsLeft -= 8;
            }
        }
        return output.ToArray();
    }
}
