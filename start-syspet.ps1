# Single-command Windows launcher for SysPet:
# Starts Brave window watcher + Windows host metrics collector in the background, then runs Docker Compose.
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$focusScript = "`"$PSScriptRoot\scripts\focus-brave.ps1`""
$metricsScript = "`"$PSScriptRoot\scripts\windows-host-metrics.ps1`""

$watcher = Start-Process -FilePath "powershell.exe" `
  -ArgumentList @("-NoProfile", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File", $focusScript) `
  -WorkingDirectory $PSScriptRoot `
  -PassThru

$metricsAgent = Start-Process -FilePath "powershell.exe" `
  -ArgumentList @("-NoProfile", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File", $metricsScript) `
  -WorkingDirectory $PSScriptRoot `
  -PassThru

try {
  Write-Host "Starting SysPet (Brave watcher + Windows host metrics active)..." -ForegroundColor Green
  docker compose up --build
} finally {
  foreach ($p in @($watcher, $metricsAgent)) {
    if ($p -and -not $p.HasExited) {
      Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
    }
  }
}
