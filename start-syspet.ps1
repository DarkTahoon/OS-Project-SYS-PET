# Single-command Windows launcher for SysPet:
# Starts the Brave minimize/restore watcher in the background, then runs Docker Compose.
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$watcher = Start-Process -FilePath "powershell.exe" `
  -ArgumentList "-NoProfile", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File", "$PSScriptRoot\scripts\focus-brave.ps1" `
  -PassThru

try {
  Write-Host "Starting SysPet (Brave auto-focus/minimize watcher active)..." -ForegroundColor Green
  docker compose up --build
} finally {
  if ($watcher -and -not $watcher.HasExited) {
    Stop-Process -Id $watcher.Id -Force -ErrorAction SilentlyContinue
  }
}
