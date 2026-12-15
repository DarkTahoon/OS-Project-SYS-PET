# GUARD DOG

`monitor.sh` periodically checks failed-login records, newly observed listening sockets, high-CPU processes outside a configurable allowlist, and optional file hashes. A high-CPU process emits one event while its PID remains continuously above the threshold, avoiding a repeated event on every scan.

```sh
bash guard/guarddog/monitor.sh [interval-seconds]
```

The component image is `guard/guarddog/Dockerfile` and uses repository root as its build context. It runs as UID 10001. The coordinated Compose service must grant the host PID and network namespaces for host process and listening-socket visibility and mount an available host authentication log read-only.

The default interval is 10 seconds. Events append to `data/security-events.jsonl` and corresponding alerts append to `data/alerts.jsonl`. The default high-CPU threshold is 80 percent of one logical CPU; set it from observed workloads before the demonstration. Configure `SYSPET_DATA_DIR`, `SYSPET_GUARD_INTERVAL_SECONDS`, `SYSPET_UNKNOWN_PROCESS_CPU_THRESHOLD`, `SYSPET_ALLOWED_PROCESSES`, `SYSPET_INTEGRITY_PATHS`, and `SYSPET_AUTH_LOG_PATH` as documented in `INTEGRATION.md`.

The initial listening-socket scan establishes a baseline; later new sockets emit warning events. The first integrity scan establishes a SHA-256 baseline that remains fixed during the run. A changed integrity state emits one warning until the monitored files return to baseline or change again. Authentication journal reads save the journald cursor; the configured auth-log fallback stores a byte cursor so old lines are not repeatedly reported. Access to authentication logs depends on host permissions; the monitor runs without root privileges and may report no login data when the OS denies access.

Run the isolated Linux smoke check with `bash guard/guarddog/test-monitor.sh`. It exercises failed-login, new listening-port, high-CPU process, and file-integrity detection using temporary fixtures and verifies the resulting security events and alerts.
