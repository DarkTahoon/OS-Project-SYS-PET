# Fast Win32 EnumWindows watcher: restores or minimizes ONLY a browser window
# (brave/msedge/chrome/firefox) whose title contains "SysPet" or "Ram-Sys".
param(
  [string]$Endpoint = "http://localhost:8080/api/v1/voice-focus",
  [int]$PollMs = 300
)

Add-Type @"
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;

public class WinFocus {
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);

  public static IntPtr FindSysPetWindow() {
    IntPtr found = IntPtr.Zero;
    EnumWindows((hWnd, lParam) => {
      if (!IsWindowVisible(hWnd)) return true;
      var sb = new StringBuilder(256);
      if (GetWindowText(hWnd, sb, sb.Capacity) > 0) {
        string title = sb.ToString();
        if (title.IndexOf("Ram-Sys", StringComparison.OrdinalIgnoreCase) >= 0 ||
            title.IndexOf("SysPet", StringComparison.OrdinalIgnoreCase) >= 0) {
          uint pid = 0;
          GetWindowThreadProcessId(hWnd, out pid);
          try {
            string pname = Process.GetProcessById((int)pid).ProcessName.ToLowerInvariant();
            if (pname == "brave" || pname == "msedge" || pname == "chrome" || pname == "firefox") {
              found = hWnd;
              return false;
            }
          } catch {}
        }
      }
      return true;
    }, IntPtr.Zero);
    return found;
  }
}
"@

$lastSeq = -1
Write-Host "Watching $Endpoint for SysPet / Ram-Sys browser window (Ctrl+C to stop)..."

while ($true) {
  try {
    $data = Invoke-RestMethod -Uri $Endpoint -TimeoutSec 2
    $seq = [int]$data.seq
    if ($lastSeq -lt 0) {
      $lastSeq = $seq
    } elseif ($seq -gt $lastSeq) {
      $lastSeq = $seq
      $hwnd = [WinFocus]::FindSysPetWindow()
      if ($hwnd -ne [IntPtr]::Zero) {
        if ($data.action -eq "minimize") {
          [WinFocus]::ShowWindowAsync($hwnd, 6) | Out-Null # SW_MINIMIZE
        } else {
          if ([WinFocus]::IsIconic($hwnd)) {
            [WinFocus]::ShowWindowAsync($hwnd, 9) | Out-Null # SW_RESTORE
          }
          [WinFocus]::SetForegroundWindow($hwnd) | Out-Null
        }
      }
    }
  } catch {
    # Ignore transient connection errors while Docker starts
  }
  Start-Sleep -Milliseconds $PollMs
}
