#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd -- "$SCRIPT_DIR/../.." && pwd)"
TEMP_DIR="$(mktemp -d)"
MONITOR_PID=""
CHILD_PIDS=()

cleanup() {
  if [[ -n "$MONITOR_PID" ]]; then
    kill "$MONITOR_PID" 2>/dev/null || true
    wait "$MONITOR_PID" 2>/dev/null || true
  fi
  for child_pid in "${CHILD_PIDS[@]}"; do
    kill "$child_pid" 2>/dev/null || true
    wait "$child_pid" 2>/dev/null || true
  done
  rm -rf -- "$TEMP_DIR"
}
trap cleanup EXIT INT TERM

for command in python3 ss yes; do
  command -v "$command" >/dev/null 2>&1 || { printf 'GUARD DOG smoke test requires %s.\n' "$command" >&2; exit 2; }
done
printf 'baseline\n' > "$TEMP_DIR/monitored.txt"
: > "$TEMP_DIR/auth.log"
env SYSPET_DATA_DIR="$TEMP_DIR/data" SYSPET_GUARD_INTERVAL_SECONDS=1 \
  SYSPET_AUTH_LOG_PATH="$TEMP_DIR/auth.log" SYSPET_INTEGRITY_PATHS="$TEMP_DIR/monitored.txt" \
  SYSPET_UNKNOWN_PROCESS_CPU_THRESHOLD=5 SYSPET_ALLOWED_PROCESSES=init \
  bash "$SCRIPT_DIR/monitor.sh" >"$TEMP_DIR/monitor.log" 2>&1 &
MONITOR_PID=$!

# Let the first pass establish baselines before introducing test events.
sleep 2
yes >/dev/null &
CHILD_PIDS+=("$!")
python3 -c 'import socket, time; s=socket.socket(); s.bind(("127.0.0.1", 0)); s.listen(); time.sleep(8)' >/dev/null 2>&1 &
CHILD_PIDS+=("$!")
sleep 2
printf 'Failed password for test from 127.0.0.1 port 22 ssh2\n' >> "$TEMP_DIR/auth.log"
printf 'changed\n' >> "$TEMP_DIR/monitored.txt"
sleep 2
kill "$MONITOR_PID" 2>/dev/null || true
wait "$MONITOR_PID" 2>/dev/null || true
MONITOR_PID=""

python3 - "$TEMP_DIR/data/security-events.jsonl" "$TEMP_DIR/data/alerts.jsonl" \
  "$PROJECT_ROOT/shared/schemas/security-event.schema.json" "$PROJECT_ROOT/shared/schemas/alert.schema.json" <<'PY'
import json
import sys
from datetime import datetime

events_path, alerts_path, event_schema_path, alert_schema_path = sys.argv[1:]
def load(path):
    with open(path, encoding="utf-8") as stream:
        return [json.loads(line) for line in stream if line.strip()]

events = load(events_path)
alerts = load(alerts_path)
with open(event_schema_path, encoding="utf-8") as stream:
    event_version = json.load(stream)["properties"]["schema_version"]["const"]
with open(alert_schema_path, encoding="utf-8") as stream:
    alert_version = json.load(stream)["properties"]["schema_version"]["const"]
expected_sources = {"failed_login", "file_integrity", "new_listening_port", "unknown_high_cpu_process"}
assert expected_sources <= {event["source"] for event in events}
for event in events:
    assert event["schema_version"] == event_version
    assert event["type"] == "security_event" and event["message"]
    datetime.fromisoformat(event["timestamp"].replace("Z", "+00:00"))
assert len(alerts) >= len(events)
for alert in alerts:
    assert alert["schema_version"] == alert_version
    assert alert["type"] == "alert" and alert["message"]

print("GUARD DOG smoke test passed (all four event sources).")
PY
