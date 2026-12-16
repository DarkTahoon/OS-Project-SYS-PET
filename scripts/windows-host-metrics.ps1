# Collects real Windows host metrics (CPU, RAM, Disk, Network, and CPU Temp)
# and posts them to SysPet's /api/v1/host-metrics endpoint every 3 seconds.
param(
  [string]$Endpoint = "http://localhost:8080/api/v1/host-metrics",
  [int]$IntervalSec = 3
)

$hostName = $env:COMPUTERNAME
Write-Host "Streaming Windows host metrics for $hostName to $Endpoint..."

function Get-HostTemperature {
  # 1. LibreHardwareMonitor / OpenHardwareMonitor WMI (if running)
  foreach ($ns in @("root/LibreHardwareMonitor", "root/OpenHardwareMonitor")) {
    try {
      $sensor = Get-CimInstance -Namespace $ns -ClassName Sensor -ErrorAction Stop |
                Where-Object { $_.SensorType -eq "Temperature" -and $_.Name -match "CPU|Package|Core" } |
                Select-Object -First 1
      if ($sensor -and $sensor.Value -gt 0 -and $sensor.Value -lt 130) {
        return [math]::Round([double]$sensor.Value, 1)
      }
    } catch {}
  }

  # 2. Windows Thermal Zone Performance Counter (works without Admin on many laptops)
  try {
    $tz = (Get-Counter '\Thermal Zone Information(*)\Temperature' -ErrorAction Stop).CounterSamples |
          Where-Object { $_.CookedValue -gt 200 -and $_.CookedValue -lt 400 } |
          Select-Object -First 1
    if ($tz) {
      return [math]::Round(($tz.CookedValue - 273.15), 1)
    }
  } catch {}

  # 3. ACPI ThermalZone WMI
  try {
    $acpi = Get-CimInstance -Namespace root/WMI -ClassName MSAcpi_ThermalZoneTemperature -ErrorAction Stop |
            Select-Object -First 1
    if ($acpi -and $acpi.CurrentTemperature -gt 2000) {
      return [math]::Round((($acpi.CurrentTemperature - 2732) / 10.0), 1)
    }
  } catch {}

  return $null
}

while ($true) {
  try {
    $ts = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")

    # CPU %
    $cpuPct = 0.0
    try {
      $cpuPct = [math]::Round((Get-Counter '\Processor(_Total)\% Processor Time' -ErrorAction Stop).CounterSamples[0].CookedValue, 1)
    } catch {
      $cpuObj = Get-CimInstance Win32_Processor -ErrorAction SilentlyContinue | Select-Object -First 1
      if ($cpuObj) { $cpuPct = [double]$cpuObj.LoadPercentage }
    }

    # RAM
    $os = Get-CimInstance Win32_OperatingSystem
    $totalMem = [int64]$os.TotalVisibleMemorySize * 1024
    $freeMem = [int64]$os.FreePhysicalMemory * 1024
    $usedMem = $totalMem - $freeMem
    $memPct = if ($totalMem -gt 0) { [math]::Round(($usedMem / $totalMem) * 100, 1) } else { 0.0 }

    # Disk (C:)
    $disk = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='C:'"
    $totalDisk = [int64]$disk.Size
    $freeDisk = [int64]$disk.FreeSpace
    $usedDisk = $totalDisk - $freeDisk
    $diskPct = if ($totalDisk -gt 0) { [math]::Round(($usedDisk / $totalDisk) * 100, 1) } else { 0.0 }

    # Network (active adapters)
    $netList = @()
    try {
      $adapters = Get-NetAdapterStatistics -ErrorAction Stop | Where-Object { $_.ReceivedBytes -gt 0 -or $_.SentBytes -gt 0 }
      foreach ($a in $adapters) {
        $netList += @{
          interface = $a.Name
          rx_bytes  = [int64]$a.ReceivedBytes
          tx_bytes  = [int64]$a.SentBytes
        }
      }
    } catch {}

    # Temperature
    $tempC = Get-HostTemperature

    $payload = @{
      schema_version = "1.0"
      timestamp      = $ts
      host           = $hostName
      type           = "metrics"
      metrics        = @{
        cpu         = @{ usage_percent = $cpuPct }
        memory      = @{
          total_bytes     = $totalMem
          used_bytes      = $usedMem
          available_bytes = $freeMem
          usage_percent   = $memPct
        }
        disk        = @(
          @{
            mount         = "C:"
            total_bytes   = $totalDisk
            used_bytes    = $usedDisk
            free_bytes    = $freeDisk
            usage_percent = $diskPct
          }
        )
        network     = $netList
        load        = @{
          one     = [math]::Round(($cpuPct / 100.0) * [Environment]::ProcessorCount, 2)
          five    = [math]::Round(($cpuPct / 100.0) * [Environment]::ProcessorCount, 2)
          fifteen = [math]::Round(($cpuPct / 100.0) * [Environment]::ProcessorCount, 2)
        }
        temperature = @{ celsius = $tempC }
      }
    } | ConvertTo-Json -Depth 6

    Invoke-RestMethod -Uri $Endpoint -Method Post -ContentType "application/json" -Body $payload -TimeoutSec 2 | Out-Null
  } catch {
    # Ignore transient startup errors while web container boots
  }
  Start-Sleep -Seconds $IntervalSec
}
