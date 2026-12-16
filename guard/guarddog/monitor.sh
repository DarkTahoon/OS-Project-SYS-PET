#!/usr/bin/env bash
set -euo pipefail

INTERVAL_SECONDS="${1:-${SYSPET_GUARD_INTERVAL_SECONDS:-10}}"
CPU_THRESHOLD="${SYSPET_UNKNOWN_PROCESS_CPU_THRESHOLD:-80}"
if [[ ! "$INTERVAL_SECONDS" =~ ^[1-9][0-9]*$ || ! "$CPU_THRESHOLD" =~ ^[1-9][0-9]*$ || "$CPU_THRESHOLD" -gt 100 ]]; then
  printf 'Interval and CPU threshold must be positive integers; CPU threshold must be at most 100.\n' >&2
  exit 2
fi

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd -- "$SCRIPT_DIR/../.." && pwd)"
DATA_DIR="${SYSPET_DATA_DIR:-$PROJECT_ROOT/data}"
HOST_NAME="${SYSPET_HOST_NAME:-$(hostname 2>/dev/null || printf unknown)}"
SECURITY_FILE="$DATA_DIR/security-events.jsonl"
ALERT_FILE="$DATA_DIR/alerts.jsonl"
STATE_DIR="$DATA_DIR/.guarddog-state"
AUTH_LOG_PATH="${SYSPET_AUTH_LOG_PATH:-/var/log/auth.log}"
TRUSTED_PORTS="${SYSPET_TRUSTED_PORTS:-8080,53}"
mkdir -p -- "$STATE_DIR"

is_trusted_port() {
  local port_line="$1"
  local port="${port_line##*:}"
  port="${port//[^0-9]/}"
  local IFS=','
  for trusted in $TRUSTED_PORTS; do
    trusted="${trusted//[^0-9]/}"
    [[ -n "$trusted" && "$port" == "$trusted" ]] && return 0
  done
  return 1
}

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

emit_event() {
  local source="$1" severity="$2" message="$3"
  local timestamp host_json source_json message_json event_id alert_id
  timestamp="$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
  host_json="$(json_escape "$HOST_NAME")"
  source_json="$(json_escape "$source")"
  message_json="$(json_escape "$message")"
  event_id="$(date -u '+%Y%m%dT%H%M%SZ')-$$-$RANDOM"
  alert_id="alert-$event_id"
  printf '{"schema_version":"1.0","timestamp":"%s","host":"%s","type":"security_event","event_id":"%s","source":"%s","severity":"%s","message":"%s"}\n' \
    "$timestamp" "$host_json" "$event_id" "$source_json" "$severity" "$message_json" >> "$SECURITY_FILE"
  printf '{"schema_version":"1.0","timestamp":"%s","host":"%s","type":"alert","alert_id":"%s","severity":"%s","source":"%s","message":"%s"}\n' \
    "$timestamp" "$host_json" "$alert_id" "$severity" "$source_json" "$message_json" >> "$ALERT_FILE"
}

get_listening_ports() {
  if command -v ss >/dev/null 2>&1; then
    ss -H -lntu 2>/dev/null | awk '{print $1, $5}' | sort -u
  fi
}

get_failed_logins() {
  local since="$1" journal_records journal_output cursor_file saved_cursor new_cursor
  if command -v journalctl >/dev/null 2>&1; then
    local -a journal_args=(--no-pager --show-cursor -o cat)
    cursor_file="$STATE_DIR/journal.cursor"
    if [[ -f "$cursor_file" ]]; then
      read -r saved_cursor < "$cursor_file" || true
      if [[ -n "${saved_cursor:-}" ]]; then
        journal_args+=(--after-cursor "$saved_cursor")
      else
        journal_args+=(--since "$since")
      fi
    else
      journal_args+=(--since "$since")
    fi
    journal_output="$(journalctl "${journal_args[@]}" 2>/dev/null || true)"
    new_cursor="$(printf '%s\n' "$journal_output" | sed -n 's/^-- cursor: //p' | tail -n 1)"
    if [[ -n "$new_cursor" ]]; then
      printf '%s\n' "$new_cursor" > "$cursor_file"
    fi
    journal_records="$(printf '%s\n' "$journal_output" | sed '/^-- cursor: /d' | grep -Ei 'failed password|authentication failure|failed login|invalid user' || true)"
    if [[ -n "$journal_records" ]]; then
      printf '%s\n' "$journal_records"
      return 0
    fi
  fi
  if [[ -f "$AUTH_LOG_PATH" && -r "$AUTH_LOG_PATH" ]]; then
    local auth_file="$AUTH_LOG_PATH"
    local cursor_file="$STATE_DIR/auth-log.cursor"
    local inode size previous_inode previous_size
    inode="$(stat -c '%i' -- "$auth_file" 2>/dev/null || printf 0)"
    size="$(wc -c < "$auth_file" | tr -d ' ')"
    if [[ ! -f "$cursor_file" ]]; then
      printf '%s %s\n' "$inode" "$size" > "$cursor_file"
      return 0
    fi
    read -r previous_inode previous_size < "$cursor_file" || true
    [[ "$previous_size" =~ ^[0-9]+$ ]] || previous_size=0
    if [[ "$inode" != "$previous_inode" || "$size" -lt "$previous_size" ]]; then
      previous_size=0
    fi
    if [[ "$size" -gt "$previous_size" ]]; then
      tail -c +$((previous_size + 1)) -- "$auth_file" | grep -Ei 'failed password|authentication failure|failed login|invalid user' || true
    fi
    printf '%s %s\n' "$inode" "$size" > "$cursor_file"
  fi
}

allowed_process() {
  local candidate="$1" allowed
  local -a allowlist
  IFS=',' read -r -a allowlist <<< "${SYSPET_ALLOWED_PROCESSES:-systemd,init,kthreadd,sshd,dockerd,containerd,bash,sh,ps,awk,sed,grep,sort,tail,journalctl,monitor.sh}"
  for allowed in "${allowlist[@]}"; do
    [[ "$candidate" == "$allowed" ]] && return 0
  done
  return 1
}

check_integrity() {
  [[ -n "${SYSPET_INTEGRITY_PATHS:-}" ]] || return 0
  local manifest="$STATE_DIR/integrity.sha256"
  local manifest_ready="$STATE_DIR/integrity.ready"
  local temporary="$STATE_DIR/integrity.current"
  local alert_state="$STATE_DIR/integrity-alerted.sha256"
  local current_fingerprint
  local path
  : > "$temporary"
  IFS=':' read -r -a integrity_paths <<< "$SYSPET_INTEGRITY_PATHS"
  for path in "${integrity_paths[@]}"; do
    [[ -f "$path" && -r "$path" ]] || continue
    sha256sum -- "$path" >> "$temporary"
  done
  if [[ ! -f "$manifest_ready" ]]; then
    cp -- "$temporary" "$manifest"
    : > "$manifest_ready"
  elif ! cmp -s -- "$manifest" "$temporary"; then
    current_fingerprint="$(sha256sum -- "$temporary" | awk '{print $1}')"
    if [[ ! -f "$alert_state" ]] || [[ "$(cat "$alert_state")" != "$current_fingerprint" ]]; then
      emit_event "file_integrity" "warning" "A monitored file changed or disappeared. Review the configured integrity paths."
      printf '%s\n' "$current_fingerprint" > "$alert_state"
    fi
  else
    rm -f -- "$alert_state"
  fi
  rm -f -- "$temporary"
}

since="$(date -u -d '1 minute ago' '+%Y-%m-%d %H:%M:%S UTC' 2>/dev/null || date -u '+%Y-%m-%d %H:%M:%S UTC')"
ports_file="$STATE_DIR/listening-ports.txt"
current_ports="$STATE_DIR/listening-ports.current"
high_cpu_pids_file="$STATE_DIR/high-cpu-pids.txt"
current_high_cpu_pids="$STATE_DIR/high-cpu-pids.current"
if [[ ! -f "$ports_file" ]]; then
  get_listening_ports > "$ports_file"
fi
touch "$high_cpu_pids_file"

while true; do
  failed_logins="$(get_failed_logins "$since")"
  if [[ -n "$failed_logins" ]]; then
    failed_count="$(printf '%s\n' "$failed_logins" | wc -l | tr -d ' ')"
    emit_event "failed_login" "warning" "Detected $failed_count failed login record(s) since the previous check."
  fi
  since="$(date -u '+%Y-%m-%d %H:%M:%S UTC')"

  get_listening_ports > "$current_ports"
  if [[ -f "$ports_file" ]]; then
    while IFS= read -r port_line; do
      [[ -n "$port_line" ]] || continue
      if is_trusted_port "$port_line"; then
        continue
      fi
      if ! grep -Fqx -- "$port_line" "$ports_file"; then
        emit_event "new_listening_port" "warning" "A new listening socket appeared: $port_line"
      fi
    done < "$current_ports"
  fi
  cp -- "$current_ports" "$ports_file"

  if command -v ps >/dev/null 2>&1; then
    : > "$current_high_cpu_pids"
    while read -r process_id cpu_percent process_name; do
      [[ "$process_id" =~ ^[0-9]+$ && -n "${process_name:-}" && "${cpu_percent:-}" =~ ^[0-9]+([.][0-9]+)?$ ]] || continue
      cpu_integer="${cpu_percent%%.*}"
      if (( cpu_integer >= CPU_THRESHOLD )) && ! allowed_process "$process_name"; then
        printf '%s\n' "$process_id" >> "$current_high_cpu_pids"
        if ! grep -Fqx -- "$process_id" "$high_cpu_pids_file"; then
          emit_event "unknown_high_cpu_process" "warning" "Unallowlisted process '$process_name' (PID $process_id) is using ${cpu_percent}% CPU."
        fi
      fi
    done < <(ps -eo pid=,pcpu=,comm= 2>/dev/null)
    sort -u "$current_high_cpu_pids" -o "$current_high_cpu_pids"
    mv -- "$current_high_cpu_pids" "$high_cpu_pids_file"
  fi

  check_integrity
  rm -f -- "$current_ports" "$current_high_cpu_pids"
  sleep "$INTERVAL_SECONDS"
done
