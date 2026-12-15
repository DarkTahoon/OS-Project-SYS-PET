# SENSES

`collect.sh` samples Linux system interfaces and appends timestamped metric records to `data/metrics.jsonl`.

```sh
bash collector/senses/collect.sh [interval-seconds]
```

The component image is `collector/senses/Dockerfile` and uses repository root as its build context. It runs as UID 10001 and expects a writable `/data` volume plus read-only host `/proc`, `/sys`, and `/` mounts at the paths configured in the image.

The default interval is 5 seconds. `SYSPET_INTERVAL_SECONDS` sets the default interval and `SYSPET_DATA_DIR` selects the shared data directory. Measurements come from the configured proc/sys roots and `df`. `SYSPET_PROC_DIR` defaults to `/proc`, `SYSPET_SYS_DIR` defaults to `/sys`, and `SYSPET_DISK_PATH` defaults to `/`. Docker integration can bind the host's proc/sys trees read-only and set the matching roots so these records describe the host rather than the collector container. Temperature uses a CPU-named hwmon sensor when available, then falls back to a thermal zone; it is `null` when neither is readable.

Each record follows the schema in the root `INTEGRATION.md`. Collector output is append-only JSON Lines. Run as a non-root user; the script does not require elevated permissions for its standard measurements.

Run the isolated Linux smoke check with `bash collector/senses/test-collect.sh`. It collects short-lived samples in a temporary directory and validates the JSON Lines fields against the local metrics schema.
