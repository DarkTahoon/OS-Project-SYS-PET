# Integration

## Shared records

Runtime files live in `data/`: `metrics.jsonl`, `security-events.jsonl`,
`predictions.jsonl`, and `alerts.jsonl`. Each component must document its writer
and consumers before integration. The Brain reads only metrics and writes only
predictions.

## Brain settings

`SYSPET_DATA_DIR`, `SYSPET_METRICS_FILE`, `SYSPET_PREDICTIONS_FILE`,
`SYSPET_THRESHOLDS_FILE`, `SYSPET_HOST_NAME`,
`SYSPET_PREDICTION_HORIZON_MINUTES`, and
`SYSPET_HISTORY_WINDOW_MINUTES` may configure the Brain. Defaults and runtime
requirements are in `brain/brain/README.md`.

## Compose and HTTP

The `face` branch's Compose file defines `collector`, `guard`, `brain`, and
`web`. It builds `brain/Dockerfile`, mounts `shared/config/` read-only into
collector and Brain, and mounts `./models:/app/models:ro` into Web. Web exposes
port 8080. See the current `docker-compose.yml` on `face` for complete host
mounts and environment variables. The team still needs to verify `docker compose
up --build` after reviewed branch integration.

The selected pet name is Ramses and the selected wake phrase is `ram-sys`.
`.env.example` sets `SYSPET_WAKE_WORD=ram-sys`. Compatible local model files are
not yet supplied; set `SYSPET_WAKE_MODEL_PATH` and `SYSPET_VOSK_MODEL_PATH` in
`.env` when the team has selected the actual files.
