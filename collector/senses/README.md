# SENSES

`collect.sh` samples Linux system interfaces and appends timestamped metric records to `data/metrics.jsonl`.

```sh
bash collector/senses/collect.sh [interval-seconds]
```

The component image is `collector/senses/Dockerfile` and uses repository root as its build context. It runs as UID 10001 and expects a writable `/data` volume plus read-only host `/proc`, `/sys`, and `/` mounts at the paths configured in the image.

The default interval is 5 seconds. `SYSPET_INTERVAL_SECONDS` sets the default interval and `SYSPET_DATA_DIR` selects the shared data directory. Measurements come from the configured proc/sys roots and `df`. `SYSPET_PROC_DIR` defaults to `/proc`, `SYSPET_SYS_DIR` defaults to `/sys`, and `SYSPET_DISK_PATH` defaults to `/`. Docker integration can bind the host's proc/sys trees read-only and set the matching roots so these records describe the host rather than the collector container. Temperature uses a CPU-named hwmon sensor when available, then falls back to a thermal zone; it is `null` when neither is readable.

Metric records and alert records follow the schemas in `shared/schemas/`. When `SYSPET_THRESHOLDS_FILE` exists, SENSES reads `cpu_tired_percent`, `memory_warning_percent`, `disk_free_warning_percent`, and `temperature_fever_celsius` from it. Set the corresponding `SYSPET_CPU_TIRED_PERCENT`, `SYSPET_MEMORY_WARNING_PERCENT`, `SYSPET_DISK_FREE_WARNING_PERCENT`, and `SYSPET_TEMPERATURE_FEVER_CELSIUS` variables to override individual values. Without a threshold file, the provisional defaults are 70%, 85%, 15% free disk, and 80 C; calibrate them using the team stress diary.

Threshold alerts are appended to `data/alerts.jsonl` on a transition into warning and once more as an informational recovery when the metric returns below its threshold. State is kept in `data/.senses-state/`. Run as a non-root user; the script does not require elevated permissions for its standard measurements.

Run the isolated Linux smoke check with `bash collector/senses/test-collect.sh`. It collects short-lived samples in a temporary directory and validates the JSON Lines fields against the local metrics schema.
