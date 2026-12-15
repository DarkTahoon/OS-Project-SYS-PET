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

The agreed services are `collector`, `brain`, `web`, and Guard Dog. Compose
ports, mounts, environment variables, API endpoints, SSE, and voice WebSocket
details remain pending coordinated integration.
