using System.Security.Cryptography;
using System.Text.RegularExpressions;
using CdrAttorneys.Api.Filters;
using CdrAttorneys.Api.Models;
using CdrAttorneys.Api.Services;
using Microsoft.AspNetCore.Mvc;

namespace CdrAttorneys.Api.Controllers;

[ApiController]
[Route("api/admin/media")]
public partial class AdminMediaController(IWebHostEnvironment env, ClamAvScannerService clamAv) : ControllerBase
{
    private const long MaxFileSizeBytes = 10 * 1024 * 1024; // 10 MB

    private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".jpg", ".jpeg", ".png", ".webp", ".gif"
    };

    public record MediaFileDto(string FileName, string Url, long SizeBytes, DateTime UploadedAt);

    private string GetUploadsDirectory()
    {
        var dir = Path.Combine(env.ContentRootPath, "data", "uploads");
        Directory.CreateDirectory(dir);
        return dir;
    }

    [HttpGet]
    [RequirePermission(Permissions.ContentRead)]
    public IActionResult List()
    {
        var dir = GetUploadsDirectory();
        var files = new DirectoryInfo(dir)
            .GetFiles()
            .Where(f => AllowedExtensions.Contains(f.Extension))
            .OrderByDescending(f => f.LastWriteTimeUtc)
            .Select(f => new MediaFileDto(
                f.Name,
                $"/uploads/{f.Name}",
                f.Length,
                f.LastWriteTimeUtc))
            .ToList();

        return Ok(files);
    }

    [HttpPost]
    [RequirePermission(Permissions.ContentUpdate)]
    [RequestSizeLimit(MaxFileSizeBytes)]
    public async Task<IActionResult> Upload(IFormFile? file)
    {
        if (file is null || file.Length == 0)
            return BadRequest(new { message = "Please select an image file to upload." });

        if (file.Length > MaxFileSizeBytes)
            return BadRequest(new { message = "Image must be 10 MB or smaller." });

        var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (string.IsNullOrEmpty(ext) || !AllowedExtensions.Contains(ext))
            return BadRequest(new { message = "Only JPG, PNG, WebP, and GIF images are allowed." });

        await using var ms = new MemoryStream();
        await file.CopyToAsync(ms);
        var rawBytes = ms.ToArray();
        if (!IsValidImageHeader(rawBytes.AsSpan(0, Math.Min(12, rawBytes.Length)), ext))
            return BadRequest(new { message = "The uploaded file is not a valid image." });

        var scan = await clamAv.ScanAsync(rawBytes);
        if (scan.ScannerUnavailable)
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { message = scan.ThreatName });
        if (!scan.IsClean)
            return BadRequest(new { message = $"Upload blocked by malware scanner ({scan.ThreatName})." });

        var rawBase = Path.GetFileNameWithoutExtension(file.FileName).ToLowerInvariant();
        var slug = NonSlugRegex().Replace(rawBase, "-").Trim('-');
        if (slug.Length > 40) slug = slug[..40].Trim('-');
        if (string.IsNullOrEmpty(slug)) slug = "image";

        var suffix = Convert.ToHexString(RandomNumberGenerator.GetBytes(4)).ToLowerInvariant();
        var safeFileName = $"{DateTime.UtcNow:yyyyMMdd}-{slug}-{suffix}{ext}";
        var fullPath = Path.Combine(GetUploadsDirectory(), safeFileName);

        await System.IO.File.WriteAllBytesAsync(fullPath, rawBytes);

        var info = new FileInfo(fullPath);
        var dto = new MediaFileDto(safeFileName, $"/uploads/{safeFileName}", info.Length, info.LastWriteTimeUtc);
        return Created(dto.Url, dto);
    }

    [HttpDelete("{fileName}")]
    [RequirePermission(Permissions.ContentDelete)]
    public IActionResult Delete(string fileName)
    {
        if (string.IsNullOrWhiteSpace(fileName) || Path.GetFileName(fileName) != fileName)
            return BadRequest(new { message = "Invalid file name." });

        var ext = Path.GetExtension(fileName);
        if (!AllowedExtensions.Contains(ext))
            return BadRequest(new { message = "Invalid file type." });

        var fullPath = Path.Combine(GetUploadsDirectory(), fileName);
        if (!System.IO.File.Exists(fullPath))
            return NotFound(new { message = "Image not found." });

        System.IO.File.Delete(fullPath);
        return NoContent();
    }

    private static bool IsValidImageHeader(ReadOnlySpan<byte> header, string ext)
    {
        return ext switch
        {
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
            _ => false
        };
    }

    [GeneratedRegex("[^a-z0-9]+")]
    private static partial Regex NonSlugRegex();
}
