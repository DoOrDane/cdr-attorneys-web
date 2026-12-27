using System.Security.Cryptography;
using System.Text;

namespace CdrAttorneys.Api.Services;

public record EncryptedBlobResult(
    string StoredFileName,
    long SizeBytes,
    string Sha256Hash,
    string NonceBase64,
    string TagBase64);

public class VaultEncryptionService
{
    private const int NonceSize = 12;
    private const int TagSize = 16;

    private readonly byte[] _key;
    private readonly string _vaultDir;

    public VaultEncryptionService(IConfiguration config, IWebHostEnvironment env)
    {
        var rawSecret = config["Vault:MasterKey"];
        if (string.IsNullOrWhiteSpace(rawSecret))
        {
            if (env.IsDevelopment())
            {
                rawSecret = "DeRose-Local-Dev-Vault-Key-Do-Not-Use-In-Production-2026!";
            }
            else
            {
                throw new InvalidOperationException(
                    "Vault:MasterKey must be configured in non-development environments.");
            }
        }

        _key = SHA256.HashData(Encoding.UTF8.GetBytes(rawSecret));
        _vaultDir = Path.Combine(env.ContentRootPath, "data", "vault");
        Directory.CreateDirectory(_vaultDir);
    }

    public async Task<EncryptedBlobResult> EncryptAndSaveAsync(Stream plaintextStream, CancellationToken ct = default)
    {
        using var ms = new MemoryStream();
        await plaintextStream.CopyToAsync(ms, ct);
        var plaintext = ms.ToArray();

        var sha256 = Convert.ToHexString(SHA256.HashData(plaintext)).ToLowerInvariant();
        var nonce = RandomNumberGenerator.GetBytes(NonceSize);
        var ciphertext = new byte[plaintext.Length];
        var tag = new byte[TagSize];

        using (var aes = new AesGcm(_key, TagSize))
        {
            aes.Encrypt(nonce, plaintext, ciphertext, tag);
        }

        var storedName = $"{Guid.NewGuid():N}.enc";
        var fullPath = Path.Combine(_vaultDir, storedName);
        await File.WriteAllBytesAsync(fullPath, ciphertext, ct);

        return new EncryptedBlobResult(
            storedName,
            plaintext.LongLength,
            sha256,
            Convert.ToBase64String(nonce),
            Convert.ToBase64String(tag));
    }

    public async Task<byte[]> DecryptAsync(
        string storedFileName,
        string nonceBase64,
        string tagBase64,
        string expectedSha256,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(storedFileName) || Path.GetFileName(storedFileName) != storedFileName)
            throw new InvalidOperationException("Invalid vault file reference.");

        var fullPath = Path.Combine(_vaultDir, storedFileName);
        if (!File.Exists(fullPath))
            throw new FileNotFoundException("Encrypted vault file not found on disk.");

        var ciphertext = await File.ReadAllBytesAsync(fullPath, ct);
        var nonce = Convert.FromBase64String(nonceBase64);
        var tag = Convert.FromBase64String(tagBase64);
        var plaintext = new byte[ciphertext.Length];

        using (var aes = new AesGcm(_key, TagSize))
        {
            aes.Decrypt(nonce, ciphertext, tag, plaintext);
        }

        var actualHash = Convert.ToHexString(SHA256.HashData(plaintext)).ToLowerInvariant();
        if (!string.IsNullOrEmpty(expectedSha256) &&
            !CryptographicOperations.FixedTimeEquals(
                Encoding.ASCII.GetBytes(actualHash),
                Encoding.ASCII.GetBytes(expectedSha256.ToLowerInvariant())))
        {
            throw new CryptographicException("Integrity check failed: SHA-256 hash mismatch.");
        }

        return plaintext;
    }

    public string EncryptString(string plaintext)
    {
        var data = Encoding.UTF8.GetBytes(plaintext);
        var nonce = RandomNumberGenerator.GetBytes(NonceSize);
        var ciphertext = new byte[data.Length];
        var tag = new byte[TagSize];
        using (var aes = new AesGcm(_key, TagSize))
        {
            aes.Encrypt(nonce, data, ciphertext, tag);
        }
        return $"{Convert.ToBase64String(nonce)}.{Convert.ToBase64String(tag)}.{Convert.ToBase64String(ciphertext)}";
    }

    public string DecryptString(string encoded)
    {
        var parts = encoded.Split('.');
        if (parts.Length != 3) throw new CryptographicException("Invalid encrypted string format.");
        var nonce = Convert.FromBase64String(parts[0]);
        var tag = Convert.FromBase64String(parts[1]);
        var ciphertext = Convert.FromBase64String(parts[2]);
        var plaintext = new byte[ciphertext.Length];
        using (var aes = new AesGcm(_key, TagSize))
        {
            aes.Decrypt(nonce, ciphertext, tag, plaintext);
        }
        return Encoding.UTF8.GetString(plaintext);
    }

    public void Delete(string storedFileName)
    {
        if (string.IsNullOrWhiteSpace(storedFileName) || Path.GetFileName(storedFileName) != storedFileName)
            return;

        var fullPath = Path.Combine(_vaultDir, storedFileName);
        if (File.Exists(fullPath))
        {
            File.Delete(fullPath);
        }
    }

    public void SecureDelete(string storedFileName)
    {
        if (string.IsNullOrWhiteSpace(storedFileName) || Path.GetFileName(storedFileName) != storedFileName)
            return;

        var fullPath = Path.Combine(_vaultDir, storedFileName);
        if (!File.Exists(fullPath))
            return;

        var length = new FileInfo(fullPath).Length;
        if (length > 0)
        {
            var chunk = new byte[Math.Min(65536, length)];
            using var fs = new FileStream(fullPath, FileMode.Open, FileAccess.Write, FileShare.None);
            var remaining = length;
            while (remaining > 0)
            {
                var toWrite = (int)Math.Min(chunk.Length, remaining);
                RandomNumberGenerator.Fill(chunk.AsSpan(0, toWrite));
                fs.Write(chunk, 0, toWrite);
                remaining -= toWrite;
            }
            fs.Flush(true);
        }

        File.Delete(fullPath);
    }
}
