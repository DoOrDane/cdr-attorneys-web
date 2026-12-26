using System.Security.Cryptography;
using System.Text;
using PdfSharp.Drawing;
using PdfSharp.Fonts;
using PdfSharp.Pdf;
using PdfSharp.Pdf.IO;

namespace CdrAttorneys.Api.Services;

public record PdfSigningMetadata(
    string DocumentTitle,
    string MatterReference,
    string SignerName,
    string SignerEmail,
    string SignerIp,
    string UserAgent,
    string SourceSha256,
    DateTime SignedAtUtc);

public record SignedPdfResult(byte[] PdfBytes, string VerificationCode, string SealHash);

internal sealed class EmbeddedFontResolver(string fontsDir) : IFontResolver
{
    private readonly byte[]? _regular = Load(Path.Combine(fontsDir, "DejaVuSans.ttf"));
    private readonly byte[]? _bold = Load(Path.Combine(fontsDir, "DejaVuSans-Bold.ttf"));

    private static byte[]? Load(string path) => File.Exists(path) ? File.ReadAllBytes(path) : null;

    public byte[]? GetFont(string faceName) => faceName switch
    {
        "DejaVuSans-Bold" => _bold ?? _regular,
        _ => _regular ?? _bold
    };

    public FontResolverInfo? ResolveTypeface(string familyName, bool isBold, bool isItalic)
    {
        return new FontResolverInfo(isBold ? "DejaVuSans-Bold" : "DejaVuSans");
    }
}

public class PdfSigningService
{
    private readonly byte[] _sealKey;
    private static int _fontInit;

    public PdfSigningService(IConfiguration config, IWebHostEnvironment env)
    {
        var keySource = config["Vault:MasterKey"] ?? "DeRose-Local-Dev-Seal-Key-2026!";
        _sealKey = SHA256.HashData(Encoding.UTF8.GetBytes($"esign-seal:{keySource}"));

        if (Interlocked.Exchange(ref _fontInit, 1) == 0)
        {
            var fontsDir = Path.Combine(env.ContentRootPath, "Assets", "Fonts");
            if (Directory.Exists(fontsDir) && GlobalFontSettings.FontResolver is null)
            {
                GlobalFontSettings.FontResolver = new EmbeddedFontResolver(fontsDir);
            }
        }
    }

    public SignedPdfResult SignPdf(byte[] sourcePdfBytes, byte[] signaturePngBytes, PdfSigningMetadata meta)
    {
        var verificationCode = $"DR-SIG-{Convert.ToHexString(RandomNumberGenerator.GetBytes(4)).ToUpperInvariant()}";
        var sastTime = meta.SignedAtUtc.AddHours(2);

        var sealPayload = $"{verificationCode}|{meta.MatterReference}|{meta.SignerEmail}|{meta.SourceSha256}|{meta.SignedAtUtc:O}|{meta.SignerIp}";
        string sealHash;
        using (var hmac = new HMACSHA256(_sealKey))
        {
            sealHash = Convert.ToHexString(hmac.ComputeHash(Encoding.UTF8.GetBytes(sealPayload))).ToLowerInvariant();
        }

        using var input = new MemoryStream(sourcePdfBytes);
        using var document = PdfReader.Open(input, PdfDocumentOpenMode.Modify);

        var page = document.AddPage();
        page.Width = XUnit.FromMillimeter(210);
        page.Height = XUnit.FromMillimeter(297);

        using var gfx = XGraphics.FromPdfPage(page);
        var ink = XColor.FromArgb(0x0D, 0x0D, 0x0D);
        var brass = XColor.FromArgb(0x7A, 0x5C, 0x22);
        var muted = XColor.FromArgb(0x52, 0x57, 0x60);
        var hairline = XColor.FromArgb(0xDC, 0xD7, 0xCC);
        var paper = XColor.FromArgb(0xFA, 0xF9, 0xF6);

        var fontHeader = new XFont("DejaVu Sans", 16, XFontStyleEx.Bold);
        var fontSub = new XFont("DejaVu Sans", 9, XFontStyleEx.Bold);
        var fontLabel = new XFont("DejaVu Sans", 8, XFontStyleEx.Bold);
        var fontBody = new XFont("DejaVu Sans", 9.5, XFontStyleEx.Regular);
        var fontMono = new XFont("DejaVu Sans", 7.5, XFontStyleEx.Regular);

        const double margin = 42;
        double y = 48;
        double contentW = page.Width.Point - (margin * 2);

        // Header banner
        gfx.DrawString("DE ROSE ATTORNEYS INC.", fontHeader, new XSolidBrush(ink), new XPoint(margin, y));
        y += 16;
        gfx.DrawString("ELECTRONIC EXECUTION & AUDIT CERTIFICATE (ECTA, ACT 25 OF 2002)", fontSub, new XSolidBrush(brass), new XPoint(margin, y));
        y += 14;
        gfx.DrawLine(new XPen(brass, 1.5), margin, y, margin + contentW, y);
        y += 28;

        // Metadata table
        void DrawRow(string label, string value, bool mono = false)
        {
            gfx.DrawString(label.ToUpperInvariant(), fontLabel, new XSolidBrush(muted), new XPoint(margin, y));
            var safeVal = value.Length > 84 ? value[..81] + "..." : value;
            gfx.DrawString(safeVal, mono ? fontMono : fontBody, new XSolidBrush(ink), new XPoint(margin + 150, y));
            y += 20;
            gfx.DrawLine(new XPen(hairline, 0.5), margin, y - 8, margin + contentW, y - 8);
        }

        DrawRow("Verification Code", verificationCode);
        DrawRow("Matter Reference", meta.MatterReference);
        DrawRow("Document Title", meta.DocumentTitle);
        DrawRow("Executed By", $"{meta.SignerName} ({meta.SignerEmail})");
        DrawRow("Signed (UTC)", meta.SignedAtUtc.ToString("yyyy-MM-dd HH:mm:ss 'UTC'"));
        DrawRow("Signed (SAST)", sastTime.ToString("yyyy-MM-dd HH:mm:ss 'SAST (UTC+2)'"));
        DrawRow("Signer IP Address", string.IsNullOrWhiteSpace(meta.SignerIp) ? "Unavailable" : meta.SignerIp);
        DrawRow("Client User-Agent", string.IsNullOrWhiteSpace(meta.UserAgent) ? "Portal Web Client" : meta.UserAgent, mono: true);
        DrawRow("Source SHA-256", meta.SourceSha256, mono: true);
        DrawRow("HMAC-SHA256 Seal", sealHash, mono: true);

        y += 18;
        gfx.DrawString("ELECTRONIC SIGNATURE", fontLabel, new XSolidBrush(brass), new XPoint(margin, y));
        y += 10;

        // Signature box
        var boxRect = new XRect(margin, y, contentW, 120);
        gfx.DrawRectangle(new XPen(brass, 1), new XSolidBrush(paper), boxRect);

        using (var sigMs = new MemoryStream(signaturePngBytes))
        {
            using var sigImg = XImage.FromStream(sigMs);
            var maxW = contentW - 40;
            var maxH = 92.0;
            var scale = Math.Min(maxW / sigImg.PixelWidth, maxH / sigImg.PixelHeight);
            var drawW = sigImg.PixelWidth * scale;
            var drawH = sigImg.PixelHeight * scale;
            var dx = margin + (contentW - drawW) / 2;
            var dy = y + (120 - drawH) / 2;
            gfx.DrawImage(sigImg, dx, dy, drawW, drawH);
        }

        y += 140;
        gfx.DrawString($"Signed electronically by {meta.SignerName} on {sastTime:yyyy-MM-dd HH:mm} SAST.", fontBody, new XSolidBrush(ink), new XPoint(margin, y));
        y += 28;

        // Legal attestation
        gfx.DrawLine(new XPen(hairline, 0.75), margin, y, margin + contentW, y);
        y += 16;
        gfx.DrawString("STATUTORY ATTESTATION", fontLabel, new XSolidBrush(muted), new XPoint(margin, y));
        y += 16;
        var attLines = new[]
        {
            "This instrument was executed electronically inside the De Rose Attorneys Inc. encrypted private client portal",
            "in accordance with the Electronic Communications and Transactions Act, 2002 (Act 25 of 2002) of South Africa.",
            "The signer explicitly confirmed intent to be bound by this document prior to execution. The original source",
            "document hash and execution metadata are sealed above via HMAC-SHA256 and stored encrypted (AES-256-GCM)."
        };
        foreach (var line in attLines)
        {
            gfx.DrawString(line, fontMono, new XSolidBrush(muted), new XPoint(margin, y));
            y += 13;
        }

        using var output = new MemoryStream();
        document.Save(output, false);
        return new SignedPdfResult(output.ToArray(), verificationCode, sealHash);
    }
}
