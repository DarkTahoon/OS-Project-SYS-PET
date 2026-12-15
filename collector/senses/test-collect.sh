#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd -- "$SCRIPT_DIR/../.." && pwd)"
TEMP_DIR="$(mktemp -d)"
trap 'rm -rf -- "$TEMP_DIR"' EXIT

for command in timeout python3; do
  command -v "$command" >/dev/null 2>&1 || { printf 'Missing test dependency: %s\n' "$command" >&2; exit 2; }
done

status=0
timeout 3s env SYSPET_DATA_DIR="$TEMP_DIR/data" SYSPET_INTERVAL_SECONDS=1 \
  bash "$SCRIPT_DIR/collect.sh" >"$TEMP_DIR/collector.log" 2>&1 || status=$?
if [[ "$status" -ne 124 ]]; then
  cat "$TEMP_DIR/collector.log" >&2
  printf 'Collector did not run until the smoke-test timeout (status %s).\n' "$status" >&2
  exit 1
fi

python3 - "$TEMP_DIR/data/metrics.jsonl" "$PROJECT_ROOT/shared/schemas/metrics.schema.json" <<'PY'
import json
import sys
from datetime import datetime

records_path, schema_path = sys.argv[1:]
with open(schema_path, encoding="utf-8") as stream:
    expected_version = json.load(stream)["properties"]["schema_version"]["const"]
with open(records_path, encoding="utf-8") as stream:
    records = [json.loads(line) for line in stream if line.strip()]

assert len(records) >= 2, f"expected repeated samples, got {len(records)}"
for record in records:
    assert record["schema_version"] == expected_version
    assert record["type"] == "metrics" and record["host"]
    datetime.fromisoformat(record["timestamp"].replace("Z", "+00:00"))
    metrics = record["metrics"]
    assert 0 <= metrics["cpu"]["usage_percent"] <= 100
    assert metrics["memory"]["total_bytes"] > 0
    assert 0 <= metrics["memory"]["usage_percent"] <= 100
    assert metrics["disk"] and isinstance(metrics["network"], list)
    assert all(0 <= disk["usage_percent"] <= 100 for disk in metrics["disk"])
    assert all(value >= 0 for period, value in metrics["load"].items())
    assert metrics["temperature"]["celsius"] is None or isinstance(metrics["temperature"]["celsius"], (int, float))

print(f"SENSES smoke test passed ({len(records)} valid JSONL records).")
PY
