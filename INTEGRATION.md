# Integration Contracts

## Shared runtime records

All records are UTF-8 JSON Lines: one JSON object per line. Timestamps are UTC RFC 3339. The shared record version is the string `"1.0"`. Services share the `data/` volume. Machine-readable schemas are in `shared/schemas/`.

Required common fields are `schema_version`, `timestamp`, `host`, and `type`.

| File | Record type | Owner |
| --- | --- | --- |
| `data/metrics.jsonl` | `metrics` | SENSES |
| `data/security-events.jsonl` | `security_event` | GUARD DOG |
| `data/predictions.jsonl` | `prediction` | BRAIN |
| `data/alerts.jsonl` | `alert` | Event producers |

Metric fields use bytes for memory and disk sizes, percentages from 0 to 100, bytes for cumulative network counters, load averages as numbers, and Celsius for temperature. Missing temperature is JSON `null`.

Security records include `event_id`, `source`, `severity`, and `message`. Prediction records include `prediction_id`, `status`, `horizon_minutes`, `reason`, and `related_metrics`. `status` is `normal` or `warning`, and `horizon_minutes` is from 0 to 30. Alert and security severity values are `info`, `warning`, or `critical`. Alert records include `alert_id`, `severity`, `source`, and `message`.

## Web and voice boundary

The Web service owns the `/api/v1/` HTTP API and `/api/v1/events` server-sent event stream. UI to voice-engine communication uses `/api/v1/voice` over WebSocket. The UI opens the WebSocket only after the user enables voice and grants microphone access. Opening the socket starts the engine; the first JSON message follows `shared/schemas/voice-audio-config.schema.json`, then the UI sends binary mono 16 kHz signed 16-bit little-endian PCM chunks no larger than two seconds. Closing the socket stops the engine and releases model references. The Web service reuses one pipeline instance per active app instead of creating a model instance per message. Audio processing, wake-word checks, recognition, command interpretation, response text, and local WAV synthesis belong to the voice module. The UI receives typed status, errors, wake detections, recognized commands, and response events; it opens panels based on recognized commands and plays audio from `voice.response`. The WebSocket handler must keep synchronous model inference off the async event loop and call `stop()` in its disconnect cleanup path.

The voice router's system snapshot uses this shape: `mood` is the current mood string; `metrics` contains the latest metrics object from a metrics record; `security_alert_count` is the number of current security alerts; `prediction_summary` is the latest plain-language prediction reason. Missing fields must be represented as unavailable in spoken responses rather than replaced with invented values.

Voice command event names are `voice.status`, `voice.error`, `voice.wake_detected`, `voice.command_recognized`, `voice.command_unrecognized`, and `voice.response`; their JSON shape is defined by `shared/schemas/voice-event.schema.json`. Events include `type` and UTC `timestamp`. Recognized command action names are `status`, `security`, `predictions`, `cpu`, `memory`, `temperature`, `disk`, and `network`. The pet is named **Ram-Sys**; its wake word is written/configured as `Ram-Sys` and pronounced **“Ramses.”** The UI displays the configured phrase. Audio models load only after voice is enabled and are released when it is disabled.

Voice processing must remain local. The WebSocket stream is active only while the user has enabled the microphone. If a local engine cannot support reliable continuous detection within the resource limits, provide push-to-talk through the same interface.

The voice module uses the pinned packages in `voice/requirements.txt` and the locally installed `espeak-ng` executable. The Web image must install these runtime dependencies. Model files are supplied locally and mounted read-only; the service must not download models during startup. Use a Vosk model that supports the command grammar used by the recognizer.

## Threshold configuration

The shared `shared/config/thresholds.json` file supplies SENSES and BRAIN with provisional CPU, memory, disk-free-space, and temperature thresholds. SENSES reads it from `SYSPET_THRESHOLDS_FILE` when mounted; explicit `SYSPET_CPU_TIRED_PERCENT`, `SYSPET_MEMORY_WARNING_PERCENT`, `SYSPET_DISK_FREE_WARNING_PERCENT`, and `SYSPET_TEMPERATURE_FEVER_CELSIUS` values override the file. Defaults are placeholders until the team calibrates them from stress-diary measurements.

## Ziad component configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `SYSPET_DATA_DIR` | repository `data/` | Shared data and state directory |
| `SYSPET_HOST_NAME` | host `hostname` command | Host identity for GUARD DOG records and collector fallback when procfs cannot supply it |
| `SYSPET_INTERVAL_SECONDS` | `5` | SENSES collection interval |
| `SYSPET_PROC_DIR` | `/proc` | SENSES procfs root; Docker sets this to the read-only host proc mount |
| `SYSPET_SYS_DIR` | `/sys` | SENSES sysfs root; Docker sets this to the read-only host sys mount |
| `SYSPET_DISK_PATH` | `/` | Path passed to `df` for disk measurements |
| `SYSPET_THRESHOLDS_FILE` | repository `shared/config/thresholds.json` | Shared warning threshold configuration |
| `SYSPET_CPU_TIRED_PERCENT` | shared config value or `70` | Override the SENSES CPU warning threshold |
| `SYSPET_MEMORY_WARNING_PERCENT` | shared config value or `85` | Override the SENSES memory warning threshold |
| `SYSPET_DISK_FREE_WARNING_PERCENT` | shared config value or `15` | Override the SENSES free-disk warning threshold |
| `SYSPET_TEMPERATURE_FEVER_CELSIUS` | shared config value or `80` | Override the SENSES temperature warning threshold |
| `SYSPET_GUARD_INTERVAL_SECONDS` | `10` | GUARD DOG scan interval |
| `SYSPET_AUTH_LOG_PATH` | `/var/log/auth.log` | Authentication log fallback path when journald has no readable records |
| `SYSPET_UNKNOWN_PROCESS_CPU_THRESHOLD` | `80` | CPU percent threshold for unallowlisted processes; first scan above 80% on one logical CPU is flagged, once per sustained process PID |
| `SYSPET_ALLOWED_PROCESSES` | built-in common process list | Comma-separated process allowlist |
| `SYSPET_INTEGRITY_PATHS` | unset | Colon-separated files to hash and monitor |
| `SYSPET_WAKE_WORD` | `Ram-Sys` | Wake word for the Ram-Sys pet, pronounced “Ramses”; provide a matching local model |
| `SYSPET_WAKE_MODEL_PATH` | unset | Local openWakeWord model file matching `SYSPET_WAKE_WORD` |
| `SYSPET_VOSK_MODEL_PATH` | unset | Local Vosk model directory for post-wake speech recognition |
| `SYSPET_WAKE_THRESHOLD` | `0.5` | Configurable wake model score cutoff; calibrate with the target microphone |
| `SYSPET_COMMAND_TIMEOUT_SECONDS` | `8` | Maximum command listening period after wake detection |
| `SYSPET_ESPEAK_EXECUTABLE` | `espeak-ng` from `PATH` | Local speech synthesis executable |

Thresholds and the allowlist must be reviewed against real team-machine measurements before final demonstration.

For host measurements in Docker, build from repository root with `collector/senses/Dockerfile` and give `collector` read-only host `/proc`, `/sys`, and `/` mounts at `/host/proc`, `/host/sys`, and `/host/rootfs`. The image sets the matching SENSES paths and writes to `/data`. Collector and Guard Dog images share UID/GID `10001`; use a shared named `data` volume or ensure a bind-mounted data directory is writable by that identity. Set `SYSPET_HOST_NAME` for GUARD DOG records and pass it to collector only when the host proc mount does not expose `/host/proc/sys/kernel/hostname`. GUARD DOG host process and socket visibility requires host PID and network namespaces; its container also needs a read-only authentication log mount where the host provides `/var/log/auth.log`. These permissions are configured only in the shared Compose file and must be documented with target OS limitations.
