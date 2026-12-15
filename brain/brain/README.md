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
history. Statuses are `warning`, `clear`, or `insufficient_data`. Warning
predictions include the projected value, latest observed value, threshold, and
explanation.
Predictions are append-only JSON Lines records conforming to schema version 1.0.
The Brain record contract is documented in `prediction.schema.json`.

The predictor rejects percentage thresholds outside 0–100 and temperature
thresholds outside 0–200 °C. Threshold values in
`shared/config/thresholds.json` are initial placeholders.
The team must tune and explain them in `DESIGN.md` using collected stress diary
data before treating them as calibrated values.
