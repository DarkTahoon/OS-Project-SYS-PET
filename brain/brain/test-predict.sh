#!/usr/bin/env bash
# Repeatable Brain smoke checks; uses isolated temporary JSONL files.
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd -- "$SCRIPT_DIR/../.." && pwd)"
PREDICTOR="$SCRIPT_DIR/predict.sh"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf -- "$TMP_DIR"' EXIT

command -v jq >/dev/null || { printf 'test: jq is required\n' >&2; exit 1; }

run_case() {
  local name="$1" expected="$2" expected_metric="${3:-}"
  SYSPET_DATA_DIR="$TMP_DIR/$name" \
  SYSPET_METRICS_FILE="$TMP_DIR/$name/metrics.jsonl" \
  SYSPET_PREDICTIONS_FILE="$TMP_DIR/$name/predictions.jsonl" \
  SYSPET_THRESHOLDS_FILE="$ROOT_DIR/shared/config/thresholds.json" \
    "$PREDICTOR"
  local actual
  actual="$(jq -r '.status' "$TMP_DIR/$name/predictions.jsonl")"
  [[ "$actual" == "$expected" ]] || {
    printf 'FAIL %s: expected %s, got %s\n' "$name" "$expected" "$actual" >&2
    exit 1
  }
  jq -e '(.schema_version == "1.0") and (.timestamp|type=="string") and (.host|type=="string" and length>0) and (.type == "prediction") and (.prediction_id|type=="string" and length>0) and (.horizon_minutes|type=="number" and .>=1) and (.reason|type=="string" and length>0) and (.related_metrics|type=="object" and has("data_sufficient")) and (if .status == "warning" then has("metric") and has("projected_value") and has("observed_value") and has("threshold") else true end)' \
    "$TMP_DIR/$name/predictions.jsonl" >/dev/null || {
      printf 'FAIL %s: prediction record violates required fields\n' "$name" >&2
      exit 1
    }
  if [[ -n "$expected_metric" ]]; then
    jq -e --arg metric "$expected_metric" '.metric == $metric' \
      "$TMP_DIR/$name/predictions.jsonl" >/dev/null || {
        printf 'FAIL %s: expected metric %s\n' "$name" "$expected_metric" >&2
        exit 1
      }
  fi
  printf 'PASS %s (%s)\n' "$name" "$actual"
}

# Empty but valid history exercises the explicit insufficient-data response.
mkdir -p "$TMP_DIR/insufficient"
: > "$TMP_DIR/insufficient/metrics.jsonl"
run_case insufficient normal
jq -e '.related_metrics.data_sufficient == false' "$TMP_DIR/insufficient/predictions.jsonl" >/dev/null

write_series() {
  local dir="$1" mode="$2"
  mkdir -p "$TMP_DIR/$dir"
  : > "$TMP_DIR/$dir/metrics.jsonl"
  for spec in "18 40" "12 40" "6 40" "0 40"; do
    read -r minutes unused <<< "$spec"
    local cpu=40 memory=40 free_percent=30 temperature=45
    local timestamp
    timestamp="$(date -u -d "$minutes minutes ago" '+%Y-%m-%dT%H:%M:%SZ')"
    case "$mode:$minutes" in
      cpu:18) cpu=30 ;; cpu:12) cpu=45 ;; cpu:6) cpu=60 ;; cpu:0) cpu=75 ;;
      memory:18) memory=40 ;; memory:12) memory=60 ;; memory:6) memory=80 ;; memory:0) memory=95 ;;
      disk:18) free_percent=60 ;; disk:12) free_percent=40 ;; disk:6) free_percent=25 ;; disk:0) free_percent=10 ;;
      temperature:18) temperature=45 ;; temperature:12) temperature=55 ;; temperature:6) temperature=70 ;; temperature:0) temperature=85 ;;
    esac
    local used_percent=$((100 - free_percent))
    jq -cn --arg timestamp "$timestamp" --arg host "brain-test" \
      --argjson cpu "$cpu" --argjson memory "$memory" \
      --argjson free_percent "$free_percent" --argjson used_percent "$used_percent" \
      --argjson temperature "$temperature" \
      '{schema_version:1,timestamp:$timestamp,host:$host,type:"metrics",metrics:{cpu:{usage_percent:$cpu},memory:{usage_percent:$memory},disk:[{mount:"/",total_bytes:1000000,used_bytes:(10000*$used_percent),free_bytes:(10000*$free_percent),usage_percent:$used_percent}],temperature:{celsius:$temperature}}}' \
      >> "$TMP_DIR/$dir/metrics.jsonl"
  done
}

write_series clear steady
run_case clear normal
jq -e '.related_metrics.data_sufficient == true' "$TMP_DIR/clear/predictions.jsonl" >/dev/null

write_series cpu-warning cpu
run_case cpu-warning warning cpu
jq -e '.metric == "cpu" and .projected_value <= 100 and .projected_value >= .threshold' \
  "$TMP_DIR/cpu-warning/predictions.jsonl" >/dev/null || {
    printf 'FAIL cpu-warning: projection or threshold fields invalid\n' >&2
    exit 1
  }

write_series memory-warning memory
run_case memory-warning warning memory

write_series disk-warning disk
run_case disk-warning warning disk_free_percent

write_series temperature-warning temperature
run_case temperature-warning warning temperature_celsius

# Invalid configuration must fail without appending a prediction record.
mkdir -p "$TMP_DIR/invalid-config"
cp "$ROOT_DIR/shared/config/thresholds.json" "$TMP_DIR/invalid-config/thresholds.json"
jq '.cpu_tired_percent = 101' "$TMP_DIR/invalid-config/thresholds.json" > "$TMP_DIR/invalid-config/bad.json"
if SYSPET_DATA_DIR="$TMP_DIR/invalid-config" \
  SYSPET_METRICS_FILE="$TMP_DIR/cpu-warning/metrics.jsonl" \
  SYSPET_PREDICTIONS_FILE="$TMP_DIR/invalid-config/predictions.jsonl" \
  SYSPET_THRESHOLDS_FILE="$TMP_DIR/invalid-config/bad.json" \
  "$PREDICTOR" >/dev/null 2>&1; then
  printf 'FAIL invalid-config: predictor accepted a percentage threshold over 100\n' >&2
  exit 1
fi
[[ ! -s "$TMP_DIR/invalid-config/predictions.jsonl" ]] || {
  printf 'FAIL invalid-config: predictor wrote output after rejecting configuration\n' >&2
  exit 1
}
printf 'PASS invalid-config (rejected)\n'

printf 'All Brain smoke checks passed.\n'
