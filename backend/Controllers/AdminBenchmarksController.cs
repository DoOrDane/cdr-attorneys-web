using CdrAttorneys.Api.Data;
using CdrAttorneys.Api.Filters;
using CdrAttorneys.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CdrAttorneys.Api.Controllers;

[ApiController]
[Route("api/admin/benchmarks")]
public class AdminBenchmarksController(AppDbContext db) : ControllerBase
{
    public record SubmitMetricRequest(string Category, string MetricName, double Value, string Unit);
    public record SubmitRunRequest(string CommitSha, string Branch, string Environment, string? Notes, List<SubmitMetricRequest> Metrics);

    [HttpGet]
    [RequirePermission(Permissions.ContentRead)]
    public async Task<IActionResult> List()
    {
        var runs = await db.BenchmarkRuns
            .AsNoTracking()
            .Include(r => r.Metrics)
            .OrderByDescending(r => r.RecordedAtUtc)
            .Take(25)
            .ToListAsync();

        var result = runs.Select(r => new
        {
            r.Id,
            r.CommitSha,
            r.Branch,
            r.Environment,
            r.RecordedAtUtc,
            r.Status,
            r.Notes,
            Metrics = r.Metrics
                .OrderBy(m => m.Category)
                .ThenBy(m => m.MetricName)
                .Select(m => new
                {
                    m.Id,
                    m.Category,
                    m.MetricName,
                    m.Value,
                    m.Unit,
                    m.BaselineValue,
                    m.DeltaPct,
                    m.Passed
                })
        });

        return Ok(result);
    }

    [HttpPost]
    [RequirePermission(Permissions.ContentUpdate)]
    public async Task<IActionResult> Record([FromBody] SubmitRunRequest request)
    {
        if (request.Metrics is null || request.Metrics.Count == 0)
            return BadRequest(new { message = "At least one benchmark metric is required." });

        var baseline = await db.BenchmarkRuns
            .AsNoTracking()
            .Include(r => r.Metrics)
            .Where(r => r.Status == "pass" && r.Environment == (request.Environment ?? "staging"))
            .OrderByDescending(r => r.RecordedAtUtc)
            .FirstOrDefaultAsync();

        var run = new BenchmarkRun
        {
            CommitSha = string.IsNullOrWhiteSpace(request.CommitSha) ? "local" : request.CommitSha.Trim(),
            Branch = string.IsNullOrWhiteSpace(request.Branch) ? "staging" : request.Branch.Trim(),
            Environment = string.IsNullOrWhiteSpace(request.Environment) ? "staging" : request.Environment.Trim(),
            Notes = request.Notes?.Trim() ?? string.Empty,
            RecordedAtUtc = DateTime.UtcNow
        };

        var allPassed = true;
        foreach (var m in request.Metrics)
        {
            var baseMetric = baseline?.Metrics.FirstOrDefault(
                bm => bm.Category.Equals(m.Category, StringComparison.OrdinalIgnoreCase) &&
                      bm.MetricName.Equals(m.MetricName, StringComparison.OrdinalIgnoreCase));

            double? baselineVal = baseMetric?.Value;
            double? deltaPct = null;
            if (baselineVal.HasValue && baselineVal.Value > 0)
            {
                deltaPct = Math.Round(((m.Value - baselineVal.Value) / baselineVal.Value) * 100.0, 2);
            }

            var passed = EvaluateMetric(m.Category, m.MetricName, m.Value, deltaPct);
            if (!passed) allPassed = false;

            run.Metrics.Add(new BenchmarkMetric
            {
                Category = m.Category.Trim(),
                MetricName = m.MetricName.Trim(),
                Value = Math.Round(m.Value, 2),
                Unit = m.Unit?.Trim() ?? string.Empty,
                BaselineValue = baselineVal,
                DeltaPct = deltaPct,
                Passed = passed
            });
        }

        run.Status = allPassed ? "pass" : "regressed";
        db.BenchmarkRuns.Add(run);
        await db.SaveChangesAsync();

        return Created($"/api/admin/benchmarks/{run.Id}", new
        {
            run.Id,
            run.CommitSha,
            run.Branch,
            run.Environment,
            run.RecordedAtUtc,
            run.Status,
            run.Notes,
            Metrics = run.Metrics.Select(m => new
            {
                m.Id,
                m.Category,
                m.MetricName,
                m.Value,
                m.Unit,
                m.BaselineValue,
                m.DeltaPct,
                m.Passed
            })
        });
    }

    private static bool EvaluateMetric(string category, string metricName, double value, double? deltaPct)
    {
        if (metricName.Equals("initial_js_gzip_kb", StringComparison.OrdinalIgnoreCase))
        {
            if (value > 150.0) return false;
            if (deltaPct.HasValue && deltaPct.Value > 5.0) return false;
            return true;
        }
        if (metricName.Equals("vulnerable_packages", StringComparison.OrdinalIgnoreCase))
        {
            return value == 0;
        }
        if (category.Equals("latency", StringComparison.OrdinalIgnoreCase))
        {
            if (deltaPct.HasValue && deltaPct.Value > 15.0) return false;
            return true;
        }
        if (category.Equals("bundle", StringComparison.OrdinalIgnoreCase) && deltaPct.HasValue && deltaPct.Value > 10.0)
        {
            return false;
        }
        return true;
    }
}
