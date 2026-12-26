param(
  [string]$BaseUrl = "https://staging.deroseattorneys.co.za",
  [string]$Environment = "staging",
  [string]$AdminToken = ""
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$FrontendDir = Join-Path $RepoRoot "frontend"
$BackendDir = Join-Path $RepoRoot "backend"
$Dotnet = Join-Path $env:LOCALAPPDATA "Microsoft\dotnet\dotnet.exe"
if (-not (Test-Path $Dotnet)) { $Dotnet = "dotnet" }
$env:PATH = "C:\Program Files\nodejs;$env:PATH"
$env:NG_CLI_ANALYTICS = "false"

Write-Host "=== 1. Security Package Audits ===" -ForegroundColor Cyan
$vulnCount = 0

Push-Location $BackendDir
$dotnetOut = & $Dotnet list package --vulnerable --include-transitive 2>&1 | Out-String
Pop-Location
if ($dotnetOut -match "has the following vulnerable packages") {
  Write-Warning "NuGet vulnerabilities detected:`n$dotnetOut"
  $vulnCount++
} else {
  Write-Host "NuGet: 0 vulnerable packages" -ForegroundColor Green
}

Push-Location $FrontendDir
$npmJson = npm.cmd audit --omit=dev --json 2>$null | Out-String
Pop-Location
$npmVulnTotal = 0
if ($npmJson) {
  $parsed = $npmJson | ConvertFrom-Json
  $npmVulnTotal = [int]($parsed.metadata.vulnerabilities.total)
}
$vulnCount += $npmVulnTotal
if ($npmVulnTotal -gt 0) {
  Write-Warning "npm audit found $npmVulnTotal production vulnerabilities"
} else {
  Write-Host "npm (prod): 0 vulnerable packages" -ForegroundColor Green
}

Write-Host "=== 2. Bundle & Asset Size Benchmarks ===" -ForegroundColor Cyan
$browserDir = Join-Path $FrontendDir "dist\frontend\browser"
if (-not (Test-Path $browserDir)) {
  throw "Frontend build output not found at $browserDir. Run ng build --configuration production first."
}

$jsFiles = Get-ChildItem $browserDir -Filter "main-*.js"
$cssFiles = Get-ChildItem $browserDir -Filter "styles-*.css"
$rawJsBytes = ($jsFiles | Measure-Object Length -Sum).Sum
$rawCssBytes = ($cssFiles | Measure-Object Length -Sum).Sum

$gzipJsBytes = 0
foreach ($f in $jsFiles) {
  $ms = New-Object System.IO.MemoryStream
  $gz = New-Object System.IO.Compression.GZipStream($ms, [System.IO.Compression.CompressionLevel]::Optimal)
  $bytes = [System.IO.File]::ReadAllBytes($f.FullName)
  $gz.Write($bytes, 0, $bytes.Length)
  $gz.Close()
  $gzipJsBytes += $ms.ToArray().Length
  $ms.Dispose()
}

$imgDir = Join-Path $browserDir "assets\images"
$imgTotalBytes = if (Test-Path $imgDir) { (Get-ChildItem $imgDir -File | Measure-Object Length -Sum).Sum } else { 0 }

$jsRawKb = [Math]::Round($rawJsBytes / 1024, 2)
$jsGzipKb = [Math]::Round($gzipJsBytes / 1024, 2)
$cssKb = [Math]::Round($rawCssBytes / 1024, 2)
$imgKb = [Math]::Round($imgTotalBytes / 1024, 2)

Write-Host "JS raw: $jsRawKb KB | JS gzip: $jsGzipKb KB | CSS: $cssKb KB | Images: $imgKb KB"

Write-Host "=== 3. Live TTFB Latency Benchmarks ($BaseUrl) ===" -ForegroundColor Cyan
$metrics = @(
  @{ category = "dependencies"; metricName = "vulnerable_packages"; value = $vulnCount; unit = "count" },
  @{ category = "bundle"; metricName = "initial_js_raw_kb"; value = $jsRawKb; unit = "KB" },
  @{ category = "bundle"; metricName = "initial_js_gzip_kb"; value = $jsGzipKb; unit = "KB" },
  @{ category = "bundle"; metricName = "initial_css_kb"; value = $cssKb; unit = "KB" },
  @{ category = "assets"; metricName = "images_total_kb"; value = $imgKb; unit = "KB" }
)

$paths = @("/", "/practice-areas", "/founder", "/portal", "/api/health", "/api/practice-areas")
foreach ($p in $paths) {
  $url = "$BaseUrl$p"
  # Warm request + 3 timed requests (median resists single-request WAN jitter)
  $null = curl.exe -s -o NUL $url
  $samples = @()
  for ($i = 0; $i -lt 3; $i++) {
    $t = curl.exe -s -o NUL -w "%{time_starttransfer}" $url
    $samples += [Math]::Round(([double]$t) * 1000, 1)
  }
  $ms = ($samples | Sort-Object)[1]
  $slug = if ($p -eq "/") { "home" } else { ($p.Trim("/") -replace "[^a-zA-Z0-9]+", "_") }
  Write-Host "  $p -> ${ms} ms TTFB (samples: $($samples -join ', '))"
  $metrics += @{ category = "latency"; metricName = "ttfb_${slug}_ms"; value = $ms; unit = "ms" }
}

if ($AdminToken) {
  Push-Location $RepoRoot
  $sha = (git rev-parse --short HEAD).Trim()
  $branch = (git rev-parse --abbrev-ref HEAD).Trim()
  Pop-Location

  $payload = @{
    commitSha = $sha
    branch = $branch
    environment = $Environment
    notes = "Automated audit & benchmark run"
    metrics = $metrics
  } | ConvertTo-Json -Depth 5

  $resp = Invoke-RestMethod -Method Post -Uri "$BaseUrl/api/admin/benchmarks" -Headers @{ Authorization = "Bearer $AdminToken" } -ContentType "application/json" -Body $payload
  Write-Host "Recorded Benchmark Run #$($resp.id): $($resp.status.ToUpper())" -ForegroundColor $(if ($resp.status -eq "pass") { "Green" } else { "Red" })
  if ($resp.status -ne "pass") { exit 2 }
}

if ($vulnCount -gt 0) { exit 1 }
