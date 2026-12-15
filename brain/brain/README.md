# BRAIN

The Brain reads recent records from `data/metrics.jsonl`, estimates short-term
trends, and appends one prediction record to `data/predictions.jsonl`.

Run from the repository root on Linux with Bash, `awk`, `jq`, and GNU `date`:

```sh
./brain/brain/predict.sh
```

Run the isolated smoke checks for insufficient history, clear conditions, and
CPU, memory, disk-free-space, and temperature warnings with:

```sh
./brain/brain/test-predict.sh
```

Paths can be overridden with `SYSPET_DATA_DIR`, `SYSPET_METRICS_FILE`,
`SYSPET_PREDICTIONS_FILE`, and `SYSPET_THRESHOLDS_FILE`. The default analysis
window is 30 minutes and the prediction horizon is 30 minutes; override those
with `SYSPET_HISTORY_WINDOW_MINUTES` and
`SYSPET_PREDICTION_HORIZON_MINUTES`.

The predictor fits a linear trend against actual UTC sample times, projects from
the latest observed value to the configured horizon, and bounds CPU, memory,
and disk percentages to 0–100%. It evaluates metrics using the latest available
history. Prediction statuses are `normal` and `warning`. A normal result marks
`related_metrics.data_sufficient` false when there is not enough history to
forecast. Warning predictions include the projected value, latest observed
value, threshold, and explanation.
Predictions are append-only JSON Lines records conforming to schema version 1.0.
The Brain record contract is documented in `prediction.schema.json`.

## Docker integration

Build from the repository root with `docker build -f brain/Dockerfile -t syspet-brain .`.
The image runs as UID/GID 10001 and needs a writable `/data` mount. The shared
Compose file should build it with `context: .` and `dockerfile: brain/Dockerfile`;
the FACE branch currently uses a bare Debian image and needs coordination with
Omar before integration. The image includes Bash, awk, coreutils, and jq.

For transition compatibility, the reader accepts metric `schema_version` as
either integer `1` (current SENSES branch) or string `"1.0"` (shared convention).
Brain output always uses the agreed string `"1.0"`. Unless
`SYSPET_HOST_NAME` is explicitly set, predictions reuse the host from recent
metric records so it matches the collector's host identity.
The Brain record contract is documented in `prediction.schema.json`.

The predictor rejects percentage thresholds outside 0–100 and temperature
thresholds outside 0–200 °C. Threshold values in
`shared/config/thresholds.json` are initial placeholders.
The team must tune and explain them in `DESIGN.md` using collected stress diary
data before treating them as calibrated values.
