# Restores and focuses the Brave (or Edge/Chrome) SysPet window on Windows
# whenever a voice command is recognized while the browser is minimized.
param(
  [string]$Endpoint = "http://localhost:8080/api/v1/voice-focus",
  [int]$PollMs = 400
)

Add-Type @"
using System;
using System.Runtime.InteropServices;
public class WinFocus {
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
}
"@

$lastTs = 0.0
Write-Host "Watching $Endpoint for SysPet voice commands (Ctrl+C to stop)..."

while ($true) {
  try {
    $data = Invoke-RestMethod -Uri $Endpoint -TimeoutSec 2
    if ($data.last_command_ts -gt $lastTs) {
      if ($lastTs -gt 0) {
        $proc = Get-Process brave, msedge, chrome -ErrorAction SilentlyContinue |
                Where-Object { $_.MainWindowHandle -ne 0 } |
                Select-Object -First 1
        if ($proc) {
          $hwnd = $proc.MainWindowHandle
          if ([WinFocus]::IsIconic($hwnd)) {
            [WinFocus]::ShowWindowAsync($hwnd, 9) | Out-Null # SW_RESTORE
          }
          [WinFocus]::SetForegroundWindow($hwnd) | Out-Null
        }
      }
      $lastTs = [double]$data.last_command_ts
    }
  } catch {
    # Ignore transient connection errors while Docker starts
  }
  Start-Sleep -Milliseconds $PollMs
}
