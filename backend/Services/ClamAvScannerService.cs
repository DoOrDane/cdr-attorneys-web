using System.Buffers.Binary;
using System.Net.Sockets;
using System.Text;

namespace CdrAttorneys.Api.Services;

public record MalwareScanResult(bool IsClean, bool ScannerUnavailable, string ThreatName);

public class ClamAvScannerService(IConfiguration config, ILogger<ClamAvScannerService> logger)
{
    public bool IsEnabled => config.GetValue<bool>("ClamAv:Enabled");
    private string Host => config["ClamAv:Host"] ?? "cdr-staging-clamav";
    private int Port => config.GetValue<int?>("ClamAv:Port") ?? 3310;

    public async Task<MalwareScanResult> ScanAsync(byte[] content, CancellationToken ct = default)
    {
        if (!IsEnabled)
        {
            return new MalwareScanResult(true, false, string.Empty);
        }

        try
        {
            using var tcp = new TcpClient();
            using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            cts.CancelAfter(TimeSpan.FromSeconds(15));

            await tcp.ConnectAsync(Host, Port, cts.Token);
            await using var stream = tcp.GetStream();

            await stream.WriteAsync("zINSTREAM\0"u8.ToArray(), cts.Token);

            const int chunkSize = 8192;
            var lenBuf = new byte[4];
            var offset = 0;
            while (offset < content.Length)
            {
                var count = Math.Min(chunkSize, content.Length - offset);
                BinaryPrimitives.WriteUInt32BigEndian(lenBuf, (uint)count);
                await stream.WriteAsync(lenBuf, cts.Token);
                await stream.WriteAsync(content.AsMemory(offset, count), cts.Token);
                offset += count;
            }

            // Terminate stream with 4 zero bytes
            Array.Clear(lenBuf, 0, 4);
            await stream.WriteAsync(lenBuf, cts.Token);
            await stream.FlushAsync(cts.Token);

            var respBuf = new byte[1024];
            var read = await stream.ReadAsync(respBuf, cts.Token);
            var response = Encoding.ASCII.GetString(respBuf, 0, read).Trim('\0', '\r', '\n', ' ');

            if (response.EndsWith("OK", StringComparison.OrdinalIgnoreCase))
            {
                return new MalwareScanResult(true, false, string.Empty);
            }

            var threat = response.Contains("FOUND", StringComparison.OrdinalIgnoreCase)
                ? response.Replace("stream:", "", StringComparison.OrdinalIgnoreCase).Trim()
                : response;
            logger.LogWarning("ClamAV flagged uploaded file: {Threat}", threat);
            return new MalwareScanResult(false, false, threat);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "ClamAV scanner unreachable at {Host}:{Port}. Failing closed.", Host, Port);
            return new MalwareScanResult(false, true, "Malware scanner temporarily unavailable.");
        }
    }
}
