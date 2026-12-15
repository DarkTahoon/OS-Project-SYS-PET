#!/usr/bin/env bash
set -euo pipefail

INTERVAL_SECONDS="${1:-${SYSPET_INTERVAL_SECONDS:-5}}"
if [[ ! "$INTERVAL_SECONDS" =~ ^[1-9][0-9]*$ ]]; then
  printf 'Interval must be a positive integer number of seconds.\n' >&2
  exit 2
fi

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd -- "$SCRIPT_DIR/../.." && pwd)"
DATA_DIR="${SYSPET_DATA_DIR:-$PROJECT_ROOT/data}"
PROC_DIR="${SYSPET_PROC_DIR:-/proc}"
SYS_DIR="${SYSPET_SYS_DIR:-/sys}"
DISK_PATH="${SYSPET_DISK_PATH:-/}"
METRICS_FILE="$DATA_DIR/metrics.jsonl"
if [[ -r "$PROC_DIR/sys/kernel/hostname" ]]; then
  read -r HOST_NAME < "$PROC_DIR/sys/kernel/hostname" || HOST_NAME=unknown
else
  HOST_NAME="${SYSPET_HOST_NAME:-$(hostname 2>/dev/null || printf unknown)}"
fi
mkdir -p -- "$DATA_DIR"

json_escape() {
  local value="$1"
  value=${value//\\/\\\\}
  value=${value//\"/\\\"}
  value=${value//$'\n'/\\n}
  value=${value//$'\r'/\\r}
  value=${value//$'\t'/\\t}
  value=${value//$'\b'/\\b}
  value=${value//$'\f'/\\f}
  printf '%s' "$value"
}

read_cpu_counters() {
  local cpu user nice system idle iowait irq softirq steal guest guest_nice
  read -r cpu user nice system idle iowait irq softirq steal guest guest_nice < "$PROC_DIR/stat"
  CPU_IDLE=$((idle + iowait))
  CPU_TOTAL=$((user + nice + system + idle + iowait + irq + softirq + steal))
}

read_cpu_counters
previous_idle=$CPU_IDLE
previous_total=$CPU_TOTAL

while true; do
  sleep "$INTERVAL_SECONDS"
  timestamp="$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
  read_cpu_counters
  total_delta=$((CPU_TOTAL - previous_total))
  idle_delta=$((CPU_IDLE - previous_idle))
  if (( total_delta > 0 )); then
    cpu_percent="$(awk -v total="$total_delta" -v idle="$idle_delta" 'BEGIN { printf "%.2f", 100 * (total-idle) / total }')"
  else
    cpu_percent=0
  fi
  previous_idle=$CPU_IDLE
  previous_total=$CPU_TOTAL

  memory_values="$(awk '
    /^MemTotal:/ { total=$2*1024 }
    /^MemAvailable:/ { available=$2*1024 }
    END {
      used=total-available
      percent=(total>0 ? 100*used/total : 0)
      printf "%.0f %.0f %.0f %.2f", total, used, available, percent
    }
  ' "$PROC_DIR/meminfo")"
  read -r memory_total memory_used memory_available memory_percent <<< "$memory_values"

  disk_values="$(df -B1 -P "$DISK_PATH" | awk 'NR==2 {gsub(/%/, "", $5); print $2, $3, $4, $5}')"
  read -r disk_total disk_used disk_free disk_percent <<< "$disk_values"
  [[ "$disk_total" =~ ^[0-9]+$ ]] || disk_total=0
  [[ "$disk_used" =~ ^[0-9]+$ ]] || disk_used=0
  [[ "$disk_free" =~ ^[0-9]+$ ]] || disk_free=0
  [[ "$disk_percent" =~ ^[0-9]+$ ]] || disk_percent=0

  network_json='[]'
  if [[ -r "$PROC_DIR/net/dev" ]]; then
    mapfile -t network_rows < <(awk 'NR>2 {gsub(/^[[:space:]]+|[[:space:]]+$/, "", $1); sub(/:$/, "", $1); if (NF>=17) printf "%s\t%s\t%s\n", $1, $2, $10}' "$PROC_DIR/net/dev")
    network_json='['
    separator=''
    for row in "${network_rows[@]}"; do
      IFS=$'\t' read -r interface rx_bytes tx_bytes <<< "$row"
      [[ "$rx_bytes" =~ ^[0-9]+$ && "$tx_bytes" =~ ^[0-9]+$ ]] || continue
      interface_json="$(json_escape "$interface")"
      network_json+="$separator{\"interface\":\"$interface_json\",\"rx_bytes\":$rx_bytes,\"tx_bytes\":$tx_bytes}"
      separator=','
    done
    network_json+=']'
  fi

  read -r load_one load_five load_fifteen _ < "$PROC_DIR/loadavg"

  temperature_json=null
  for hwmon_path in "$SYS_DIR"/class/hwmon/hwmon*; do
    [[ -r "$hwmon_path/name" ]] || continue
    read -r hwmon_name < "$hwmon_path/name" || continue
    hwmon_name="${hwmon_name,,}"
    [[ "$hwmon_name" =~ (coretemp|k10temp|zenpower|cpu|soc) ]] || continue
    for temperature_file in "$hwmon_path"/temp*_input; do
      [[ -r "$temperature_file" ]] || continue
      read -r temperature_raw < "$temperature_file" || continue
      [[ "$temperature_raw" =~ ^-?[0-9]+$ ]] || continue
      temperature_json="$(awk -v raw="$temperature_raw" 'BEGIN { printf "%.2f", raw/1000 }')"
      break 2
    done
  done

  if [[ "$temperature_json" == null ]]; then
    for temperature_file in "$SYS_DIR"/class/thermal/thermal_zone*/temp; do
      [[ -r "$temperature_file" ]] || continue
      read -r temperature_raw < "$temperature_file" || continue
      [[ "$temperature_raw" =~ ^-?[0-9]+$ ]] || continue
      temperature_json="$(awk -v raw="$temperature_raw" 'BEGIN { printf "%.2f", raw/1000 }')"
      break
    done
  fi

  host_json="$(json_escape "$HOST_NAME")"
  printf '{"schema_version":1,"timestamp":"%s","host":"%s","type":"metrics","metrics":{"cpu":{"usage_percent":%s},"memory":{"total_bytes":%s,"used_bytes":%s,"available_bytes":%s,"usage_percent":%s},"disk":[{"mount":"/","total_bytes":%s,"used_bytes":%s,"free_bytes":%s,"usage_percent":%s}],"network":%s,"load":{"one":%s,"five":%s,"fifteen":%s},"temperature":{"celsius":%s}}}\n' \
    "$timestamp" "$host_json" "$cpu_percent" "$memory_total" "$memory_used" "$memory_available" "$memory_percent" \
    "$disk_total" "$disk_used" "$disk_free" "$disk_percent" "$network_json" "$load_one" "$load_five" "$load_fifteen" "$temperature_json" >> "$METRICS_FILE"
done
