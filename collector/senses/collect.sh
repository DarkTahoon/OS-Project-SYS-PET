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
THRESHOLDS_FILE="${SYSPET_THRESHOLDS_FILE:-$PROJECT_ROOT/shared/config/thresholds.json}"
METRICS_FILE="$DATA_DIR/metrics.jsonl"
ALERT_FILE="$DATA_DIR/alerts.jsonl"
STATE_DIR="$DATA_DIR/.senses-state"
STATE_FILE="$STATE_DIR/thresholds.state"
if [[ -r "$PROC_DIR/sys/kernel/hostname" ]]; then
  read -r HOST_NAME < "$PROC_DIR/sys/kernel/hostname" || HOST_NAME=unknown
else
  HOST_NAME="${SYSPET_HOST_NAME:-$(hostname 2>/dev/null || printf unknown)}"
fi
mkdir -p -- "$DATA_DIR" "$STATE_DIR"

configured_cpu=""
configured_memory=""
configured_disk=""
configured_temperature=""
if [[ -f "$THRESHOLDS_FILE" ]]; then
  if ! command -v jq >/dev/null 2>&1; then
    printf 'jq is required to read the threshold file: %s\n' "$THRESHOLDS_FILE" >&2
    exit 2
  fi
  threshold_values="$(jq -er '
    [.cpu_tired_percent, .memory_warning_percent, .disk_free_warning_percent, .temperature_fever_celsius]
    | if all(.[]; type == "number") then @tsv else error("threshold values must be numbers") end
  ' "$THRESHOLDS_FILE")" || {
    printf 'Threshold configuration is invalid: %s\n' "$THRESHOLDS_FILE" >&2
    exit 2
  }
  read -r configured_cpu configured_memory configured_disk configured_temperature <<< "$threshold_values"
fi

CPU_THRESHOLD="${SYSPET_CPU_TIRED_PERCENT:-${configured_cpu:-70}}"
MEMORY_THRESHOLD="${SYSPET_MEMORY_WARNING_PERCENT:-${configured_memory:-85}}"
DISK_FREE_THRESHOLD="${SYSPET_DISK_FREE_WARNING_PERCENT:-${configured_disk:-15}}"
TEMPERATURE_THRESHOLD="${SYSPET_TEMPERATURE_FEVER_CELSIUS:-${configured_temperature:-80}}"

valid_threshold() {
  local name="$1" value="$2" maximum="$3"
  if ! awk -v value="$value" -v maximum="$maximum" \
    'BEGIN { exit !(value ~ /^[0-9]+([.][0-9]+)?$/ && value+0 >= 0 && value+0 <= maximum) }'; then
    printf '%s must be numeric and between 0 and %s.\n' "$name" "$maximum" >&2
    exit 2
  fi
}
valid_threshold SYSPET_CPU_TIRED_PERCENT "$CPU_THRESHOLD" 100
valid_threshold SYSPET_MEMORY_WARNING_PERCENT "$MEMORY_THRESHOLD" 100
valid_threshold SYSPET_DISK_FREE_WARNING_PERCENT "$DISK_FREE_THRESHOLD" 100
valid_threshold SYSPET_TEMPERATURE_FEVER_CELSIUS "$TEMPERATURE_THRESHOLD" 200

declare -A threshold_states=()
if [[ -r "$STATE_FILE" ]]; then
  while IFS='=' read -r state_key state_value; do
    case "$state_key" in
      cpu|memory|disk|temperature)
        [[ "$state_value" == warning || "$state_value" == normal ]] && threshold_states["$state_key"]="$state_value"
        ;;
    esac
  done < "$STATE_FILE"
fi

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

emit_alert() {
  local source="$1" severity="$2" message="$3"
  local source_json message_json alert_id
  source_json="$(json_escape "$source")"
  message_json="$(json_escape "$message")"
  alert_id="alert-$(date -u '+%Y%m%dT%H%M%SZ')-$$-$RANDOM"
  printf '{"schema_version":"1.0","timestamp":"%s","host":"%s","type":"alert","alert_id":"%s","severity":"%s","source":"%s","message":"%s"}\n' \
    "$timestamp" "$host_json" "$alert_id" "$severity" "$source_json" "$message_json" >> "$ALERT_FILE"
}

update_threshold_state() {
  local key="$1" source="$2" breached="$3" warning_message="$4"
  local previous="${threshold_states[$key]:-normal}"
  if [[ "$breached" == true && "$previous" != warning ]]; then
    emit_alert "$source" warning "$warning_message"
    threshold_states["$key"]=warning
  elif [[ "$breached" == false && "$previous" == warning ]]; then
    emit_alert "$source" info "${key^} returned below its warning threshold."
    threshold_states["$key"]=normal
  fi
}

save_threshold_states() {
  local temporary="$STATE_FILE.tmp.$$" key
  : > "$temporary"
  for key in cpu memory disk temperature; do
    printf '%s=%s\n' "$key" "${threshold_states[$key]:-normal}" >> "$temporary"
  done
  mv -- "$temporary" "$STATE_FILE"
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
  printf '{"schema_version":"1.0","timestamp":"%s","host":"%s","type":"metrics","metrics":{"cpu":{"usage_percent":%s},"memory":{"total_bytes":%s,"used_bytes":%s,"available_bytes":%s,"usage_percent":%s},"disk":[{"mount":"/","total_bytes":%s,"used_bytes":%s,"free_bytes":%s,"usage_percent":%s}],"network":%s,"load":{"one":%s,"five":%s,"fifteen":%s},"temperature":{"celsius":%s}}}\n' \
    "$timestamp" "$host_json" "$cpu_percent" "$memory_total" "$memory_used" "$memory_available" "$memory_percent" \
    "$disk_total" "$disk_used" "$disk_free" "$disk_percent" "$network_json" "$load_one" "$load_five" "$load_fifteen" "$temperature_json" >> "$METRICS_FILE"

  if awk -v value="$cpu_percent" -v threshold="$CPU_THRESHOLD" 'BEGIN { exit !(value >= threshold) }'; then
    cpu_breached=true
  else
    cpu_breached=false
  fi
  update_threshold_state cpu senses.cpu "$cpu_breached" "CPU usage ${cpu_percent}% reached the tired threshold ${CPU_THRESHOLD}%."

  if awk -v value="$memory_percent" -v threshold="$MEMORY_THRESHOLD" 'BEGIN { exit !(value >= threshold) }'; then
    memory_breached=true
  else
    memory_breached=false
  fi
  update_threshold_state memory senses.memory "$memory_breached" "Memory usage ${memory_percent}% reached the warning threshold ${MEMORY_THRESHOLD}%."

  disk_free_percent="$(awk -v free="$disk_free" -v disk_size="$disk_total" 'BEGIN { printf "%.2f", (disk_size > 0 ? 100 * free / disk_size : 0) }')"
  if (( disk_total > 0 )) && awk -v value="$disk_free_percent" -v threshold="$DISK_FREE_THRESHOLD" 'BEGIN { exit !(value <= threshold) }'; then
    disk_breached=true
  else
    disk_breached=false
  fi
  update_threshold_state disk senses.disk "$disk_breached" "Disk free space ${disk_free_percent}% reached the warning threshold ${DISK_FREE_THRESHOLD}%."

  if [[ "$temperature_json" != null ]] && awk -v value="$temperature_json" -v threshold="$TEMPERATURE_THRESHOLD" 'BEGIN { exit !(value >= threshold) }'; then
    temperature_breached=true
  else
    temperature_breached=false
  fi
  update_threshold_state temperature senses.temperature "$temperature_breached" "CPU temperature ${temperature_json} C reached the fever threshold ${TEMPERATURE_THRESHOLD} C."
  save_threshold_states
done
