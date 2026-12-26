namespace CdrAttorneys.Api.Services;

public static class FileValidationHelper
{
    public static bool HasValidMagicBytes(ReadOnlySpan<byte> header, string extension)
    {
        var ext = extension.ToLowerInvariant();
        if (header.Length == 0) return false;

        // Explicitly reject PE/ELF executables regardless of extension
        if (header.Length >= 2 && header[0] == 0x4D && header[1] == 0x5A) return false; // MZ
        if (header.Length >= 4 && header[0] == 0x7F && header[1] == 0x45 && header[2] == 0x4C && header[3] == 0x46) return false; // ELF

        return ext switch
        {
            ".pdf" => header.Length >= 4 &&
                header[0] == 0x25 && header[1] == 0x50 && header[2] == 0x44 && header[3] == 0x46, // %PDF
            ".docx" or ".xlsx" => header.Length >= 4 &&
                header[0] == 0x50 && header[1] == 0x4B && (header[2] == 0x03 || header[2] == 0x05 || header[2] == 0x07), // ZIP
            ".doc" or ".xls" => header.Length >= 4 &&
                header[0] == 0xD0 && header[1] == 0xCF && header[2] == 0x11 && header[3] == 0xE0, // OLE2
            ".jpg" or ".jpeg" => header.Length >= 3 &&
                header[0] == 0xFF && header[1] == 0xD8 && header[2] == 0xFF,
            ".png" => header.Length >= 8 &&
                header[0] == 0x89 && header[1] == 0x50 && header[2] == 0x4E && header[3] == 0x47 &&
                header[4] == 0x0D && header[5] == 0x0A && header[6] == 0x1A && header[7] == 0x0A,
            ".gif" => header.Length >= 4 &&
                header[0] == 0x47 && header[1] == 0x49 && header[2] == 0x46 && header[3] == 0x38,
            ".webp" => header.Length >= 12 &&
                header[0] == 0x52 && header[1] == 0x49 && header[2] == 0x46 && header[3] == 0x46 &&
                header[8] == 0x57 && header[9] == 0x45 && header[10] == 0x42 && header[11] == 0x50,
            ".txt" => !header.Contains((byte)0x00),
            _ => false
        };
    }
}
