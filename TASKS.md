# Project Tasks and Handoff

## Current state

- Current branch: `senses`.
- Repository baseline: initial README commit; no existing component source or pyramid assets were present in the public checkout at start.
- Ziad owns SENSES, GUARD DOG, and voice processing.

## Completed in this work session

- Added a Linux metric collector that writes the agreed JSON Lines metric shape.
- Added Guard Dog polling for failed login records, new listening sockets, high-CPU processes outside the configurable allowlist, and optional SHA-256 file monitoring.
- Added a local audio pipeline with configurable wake phrase, post-wake Vosk command recognition, live-data command routing, and local eSpeak NG WAV synthesis.
- Added machine-readable JSON Schemas for metrics, security events, alerts, and predictions.
- Added a WebSocket event schema and command router output for separate command and response events.
- Added voice status and error event builders for the recognition-engine adapter boundary.
- Pinned local voice package versions and documented the binary PCM input and WAV response contracts.
- Added non-root Docker images for SENSES and GUARD DOG; coordinated Compose host mounts remain pending.
- Prepared both images to share writable data through UID/GID 10001.
- Made the collector procfs, sysfs, and disk roots configurable for host bind mounts.
- Added CPU temperature collection from matching hwmon sensors with thermal-zone fallback.
- Made the authentication log fallback path configurable for Linux distributions with different auth log locations.
- Specified WebSocket open/close lifecycle and one active model instance to limit duplicate model memory.
- Hardened voice replies so invalid or missing metric values are reported as unavailable.
- Documented host identity and the minimum host namespace/log mounts needed for container-level checks.
- Added Docker build-context exclusions for local history, evidence, and Git metadata.
- Prevented repeated authentication-log reads with journald and file byte cursors, and kept the file-integrity reference baseline fixed after a detected change.
- Documented shared data paths, field names, voice interface, configuration, architecture, and design decisions.
- Updated README ownership and project state.
- Added repeatable SENSES and GUARD DOG smoke tests plus engine-independent voice-router unit tests.
- Added configurable threshold-crossing alerts and recovery events to SENSES using the shared threshold field names.
- Aligned SENSES and GUARD DOG record producers and shared schemas to `schema_version: "1.0"`.
- Ran the SENSES collector and verified repeated JSONL samples in Ubuntu WSL.
- Verified SENSES emits a threshold alert and its metrics/alert records match the local schemas' required fields.
- Ran all four GUARD DOG checks in Ubuntu WSL: failed login, new listening port, high-CPU process, and file integrity.
- Ran nine voice command-router and pipeline-lifecycle unit tests in Ubuntu WSL.

## Remaining work

- Selected Feverish VM fallback: `memory.usage_percent >= 85` when `temperature.celsius` is `null`; validate the provisional cutoff against stress diaries.
- Team: provide licensed local wake-word and Vosk models matching the **Ram-Sys** wake word, pronounced “Ramses.”
- Reviewers: review the `senses`, `brain`, and `face` pull requests before they are merged, as required by the assignment.
- Integration: build and exercise the complete Compose stack after review and integration; Docker CLI is not available in this environment.
- Evidence: calibrate thresholds from team stress diary data and complete the stress diary, bug stories, decision log, and component-level validation evidence.

## Known limits

- The local `senses` branch does not contain the separately pushed FACE or BRAIN implementations. Latest fetched heads are `origin/face` (`6102596`) and `origin/brain` (`b671239`); neither is merged into `main` yet.
- FACE and BRAIN now use the shared string record version `"1.0"`; SENSES, GUARD DOG, and the local record schemas have been aligned to that convention.
- Latest FACE commits `a07b19e`, `d8df26b`, `53bda93`, and `6102596` provide the PCM/`voice.*` contract, Compose mounts, PTT-only audio lifecycle, Ram-Sys pet identity, and aligned 1.0 record version documentation. The wake phrase is written/configured as Ram-Sys and pronounced “Ramses.” Confirm behavior during integrated review, including interaction with continuous voice.
- Voice processing still requires locally supplied wake-word and Vosk models matching `SYSPET_WAKE_WORD=Ram-Sys` (pronounced “Ramses”); model availability is a team dependency.
- SENSES and GUARD DOG smoke checks and voice-router unit tests passed in Ubuntu WSL. The Brain test suite could not run because `jq` is not installed in that WSL distro. Docker Compose could not be checked because Docker CLI is unavailable here.
- Authentication log access depends on host permissions. Temperature is null when no readable thermal zone exists.

## Remote branch review and integration blockers

- **Ziad / FACE integration:** pushed `origin/face` at `6102596`; the UI, report, pyramid asset, API/SSE/voice WebSocket server, updated Compose file, Ram-Sys identity, and aligned 1.0 record version documentation are present there. The wake phrase is written/configured Ram-Sys and pronounced “Ramses.”
- **Garf / BRAIN:** pushed `origin/brain` at `b671239`; the predictor uses the shared prediction schema. Its Dockerfile, threshold placeholders, and smoke tests are present; latest Compose now builds it from `brain/Dockerfile`.
- **Shared integration:** the Feverish VM fallback is memory usage at 85% when temperature is unavailable. Component PRs need review before merge to `main`.

## Next steps

1. Obtain licensed local models matching the Ram-Sys wake word (pronounced “Ramses”).
2. Review the component PRs, then integrate the reviewed branches.
3. Exercise the full Compose stack and finish threshold calibration and assignment evidence.
