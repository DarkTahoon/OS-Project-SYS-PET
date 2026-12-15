#!/usr/bin/env bash
# Analyze recent JSONL measurements and append one reasoned prediction.
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd -- "$SCRIPT_DIR/../.." && pwd)"
DATA_DIR="${SYSPET_DATA_DIR:-$ROOT_DIR/data}"
METRICS_FILE="${SYSPET_METRICS_FILE:-$DATA_DIR/metrics.jsonl}"
PREDICTIONS_FILE="${SYSPET_PREDICTIONS_FILE:-$DATA_DIR/predictions.jsonl}"
CONFIG_FILE="${SYSPET_THRESHOLDS_FILE:-$ROOT_DIR/shared/config/thresholds.json}"
HOST_NAME="${SYSPET_HOST_NAME:-$(hostname 2>/dev/null || printf unknown)}"
HORIZON_MINUTES="${SYSPET_PREDICTION_HORIZON_MINUTES:-30}"
WINDOW_MINUTES="${SYSPET_HISTORY_WINDOW_MINUTES:-30}"

die() { printf 'brain: %s\n' "$*" >&2; exit 1; }
command -v awk >/dev/null || die 'awk is required'
command -v date >/dev/null || die 'date is required'
command -v hostname >/dev/null || die 'hostname is required'
[[ -r "$METRICS_FILE" ]] || die "metrics history is missing or unreadable: $METRICS_FILE"
[[ -r "$CONFIG_FILE" ]] || die "threshold configuration is missing or unreadable: $CONFIG_FILE"
[[ "$HORIZON_MINUTES" =~ ^[1-9][0-9]*$ ]] || die 'prediction horizon must be a positive integer'
[[ "$WINDOW_MINUTES" =~ ^[1-9][0-9]*$ ]] || die 'history window must be a positive integer'
mkdir -p -- "$DATA_DIR"

timestamp="$(date -u '+%Y-%m-%dT%H:%M:%SZ')" || die 'cannot read UTC clock'
prediction_id="brain-$(date -u '+%Y%m%dT%H%M%SZ')-$$"

# jq is used only to safely read the JSONL contract and config; awk performs
# the rolling-window/trend analysis. Each stream line is validated independently.
command -v jq >/dev/null || die 'jq is required for JSON Lines parsing'
cpu_limit="$(jq -er '.cpu_tired_percent' "$CONFIG_FILE")" || die 'invalid cpu_tired_percent config'
memory_limit="$(jq -er '.memory_warning_percent' "$CONFIG_FILE")" || die 'invalid memory_warning_percent config'
disk_limit="$(jq -er '.disk_free_warning_percent' "$CONFIG_FILE")" || die 'invalid disk_free_warning_percent config'
temp_limit="$(jq -er '.temperature_fever_celsius' "$CONFIG_FILE")" || die 'invalid temperature_fever_celsius config'

jq -e '
  (.cpu_tired_percent | type == "number" and . >= 0 and . <= 100) and
  (.memory_warning_percent | type == "number" and . >= 0 and . <= 100) and
  (.disk_free_warning_percent | type == "number" and . >= 0 and . <= 100) and
  (.temperature_fever_celsius | type == "number" and . >= 0 and . <= 200)
' "$CONFIG_FILE" >/dev/null || die 'thresholds must be numeric and within supported ranges'

# Normalize valid records to timestamp epoch plus numeric metric columns.
normalized="$(jq -r --argjson now "$(date -u +%s)" --argjson window "$((WINDOW_MINUTES*60))" '
  def epoch: try ((.timestamp | fromdateiso8601)) catch 0;
  # Accept numeric v1 emitted by the current SENSES branch and the agreed
  # string version. BRAIN output remains on the shared "1.0" convention.
  select((.schema_version == "1.0" or .schema_version == 1) and .type == "metrics" and (.metrics|type=="object"))
  | select((epoch) >= ($now - $window) and (epoch) <= $now)
  | [(epoch), (.metrics.cpu.usage_percent // ""),
     (.metrics.memory.usage_percent // ""),
     ([.metrics.disk[]? | select(.total_bytes > 0) | (.free_bytes / .total_bytes * 100)] | if length==0 then "" else min end),
     (.metrics.temperature.celsius // "")]
  | @tsv' "$METRICS_FILE" 2>/dev/null)" || die 'failed to read metrics history'

# Keep prediction host identity aligned with the collector record when the
# deployment has not explicitly supplied SYSPET_HOST_NAME.
if [[ -z "${SYSPET_HOST_NAME:-}" ]]; then
  latest_metric_host="$(jq -r --argjson now "$(date -u +%s)" --argjson window "$((WINDOW_MINUTES*60))" '
    def epoch: try ((.timestamp | fromdateiso8601)) catch 0;
    select((.schema_version == "1.0" or .schema_version == 1) and .type == "metrics")
    | select((epoch) >= ($now - $window) and (epoch) <= $now)
    | .host // empty' "$METRICS_FILE" 2>/dev/null | tail -n 1)"
  [[ -z "$latest_metric_host" ]] || HOST_NAME="$latest_metric_host"
fi

result="$(printf '%s\n' "$normalized" | awk -F '\t' \
  -v cpu_limit="$cpu_limit" -v mem_limit="$memory_limit" \
  -v disk_limit="$disk_limit" -v temp_limit="$temp_limit" \
  -v horizon="$HORIZON_MINUTES" '
function valid(x) { return x ~ /^-?[0-9]+([.][0-9]+)?$/ }
{
  n++
  t[n]=$1+0
  for (k=1;k<=4;k++) if (valid($(k+1))) { a[k,n]=$(k+1)+0; count[k]++ }
}
END {
  if(n<3) { print "insufficient_history"; exit }
  # Linear regression uses actual sample times. Project from each metrics
  # latest valid value and bound percentage metrics to their physical range.
  base=t[1]
  for(k=1;k<=4;k++) {
    sx=sy=sxx=sxy=0; c=0; latest_time=-1; latest=0
    for(i=1;i<=n;i++) if(valid(a[k,i])) {
      x=(t[i]-base)/60; y=a[k,i]; sx+=x; sy+=y; sxx+=x*x; sxy+=x*y; c++
      if(t[i]>=latest_time) { latest_time=t[i]; latest=y }
    }
    if(c>=2 && (c*sxx-sx*sx)!=0) {
      slope=(c*sxy-sx*sy)/(c*sxx-sx*sx)
      projected=latest+slope*horizon
      if(k<=3) { if(projected<0) projected=0; if(projected>100) projected=100 }
      p[k]=projected; latest_value[k]=latest; has[k]=1
    }
  }
  if(has[1] && p[1]>=cpu_limit) { printf "cpu\t%.2f\t%.2f\t%.2f\n",p[1],latest_value[1],cpu_limit; exit }
  if(has[2] && p[2]>=mem_limit) { printf "memory\t%.2f\t%.2f\t%.2f\n",p[2],latest_value[2],mem_limit; exit }
  if(has[3] && p[3]<=disk_limit) { printf "disk_free_percent\t%.2f\t%.2f\t%.2f\n",p[3],latest_value[3],disk_limit; exit }
  if(has[4] && p[4]>=temp_limit) { printf "temperature_celsius\t%.2f\t%.2f\t%.2f\n",p[4],latest_value[4],temp_limit; exit }
  print "no_issue"
}')"

if [[ "$result" == insufficient_history ]]; then
  jq -cn --arg ts "$timestamp" --arg host "$HOST_NAME" --arg id "$prediction_id" \
    --argjson horizon "$HORIZON_MINUTES" \
    '{schema_version:"1.0",timestamp:$ts,host:$host,type:"prediction",prediction_id:$id,status:"normal",horizon_minutes:$horizon,reason:"Insufficient recent measurements for a reliable prediction.",related_metrics:{data_sufficient:false}}' \
    >> "$PREDICTIONS_FILE"
  exit 0
fi

if [[ "$result" == no_issue ]]; then
  jq -cn --arg ts "$timestamp" --arg host "$HOST_NAME" --arg id "$prediction_id" \
    --argjson horizon "$HORIZON_MINUTES" \
    '{schema_version:"1.0",timestamp:$ts,host:$host,type:"prediction",prediction_id:$id,status:"normal",horizon_minutes:$horizon,reason:"Recent measurements do not project any configured warning threshold within the prediction horizon.",related_metrics:{data_sufficient:true}}' \
    >> "$PREDICTIONS_FILE"
  exit 0
fi

IFS=$'\t' read -r metric projected observed threshold <<< "$result"
reason="Trend for $metric projects $projected within $HORIZON_MINUTES minutes; recent observed value was $observed and configured warning threshold is $threshold."
jq -cn --arg schema_version '1.0' --arg timestamp "$timestamp" --arg host "$HOST_NAME" \
  --arg prediction_id "$prediction_id" --arg metric "$metric" --arg reason "$reason" \
  --argjson horizon_minutes "$HORIZON_MINUTES" --argjson projected_value "$projected" \
  --argjson observed_value "$observed" --argjson threshold "$threshold" \
  '{schema_version:$schema_version,timestamp:$timestamp,host:$host,type:"prediction",prediction_id:$prediction_id,status:"warning",horizon_minutes:$horizon_minutes,reason:$reason,metric:$metric,projected_value:$projected_value,observed_value:$observed_value,threshold:$threshold,related_metrics:{data_sufficient:true,metric:$metric,projected_value:$projected_value,observed_value:$observed_value,threshold:$threshold}}' \
  >> "$PREDICTIONS_FILE"
