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
- Ran the SENSES collector and verified repeated JSONL samples in Ubuntu WSL.
- Ran all four GUARD DOG checks in Ubuntu WSL: failed login, new listening port, high-CPU process, and file integrity.
- Ran five voice command-router unit tests in Ubuntu WSL.

## Remaining work

- Coordinate and settle the shared metric and prediction record contracts before integration.
- Coordinate and settle the voice WebSocket audio, event, command, and playback contracts with Omar.
- Add threshold-crossing alerts to SENSES using the team-approved threshold config and measured values.
- Choose and document the extra metric used for the Feverish mood when CPU temperature is unavailable in a VM.
- Integrate the collector and Guard Dog into the coordinated Docker Compose configuration.
- Supply licensed local wake-word and Vosk models and connect the pipeline to the WebSocket handler.
- Install the pinned voice dependencies and eSpeak NG in the coordinated Web image.
- Connect the UI's microphone capture, live event display, panel routing, and WAV playback to the agreed WebSocket boundary.
- Calibrate thresholds from team stress diary data and complete the evidence pack, bug stories, decision log, and component-level validation.

## Known limits

- The local `senses` branch does not contain the separately pushed FACE or BRAIN implementations. The fetched heads are `origin/face` (`8a74593`) and `origin/brain` (`1bfa758`); neither is merged into `main` yet.
- Shared schemas currently disagree: this branch emits integer `schema_version: 1`; FACE and BRAIN use string `"1.0"`. Prediction status values and required prediction fields also differ between the schemas and producer.
- Voice contracts currently disagree: FACE sends MediaRecorder chunks and `ptt_start`/`ptt_stop`; the voice pipeline requires an audio config followed by raw PCM. Event type names and command fields differ, and the FACE branch has no server-side voice WebSocket handler yet.
- Voice processing requires locally supplied wake-word and Vosk models and the eSpeak NG executable; those models and the WebSocket handler are not present on this branch.
- SENSES and GUARD DOG smoke checks and voice-router unit tests passed in Ubuntu WSL. The Brain test suite could not run because `jq` is not installed in that WSL distro. Docker Compose could not be checked because Docker CLI is unavailable here.
- Authentication log access depends on host permissions. Temperature is null when no readable thermal zone exists.

## Remote branch review and integration blockers

- **Omar / FACE:** pushed `origin/face`; the UI, report, pyramid asset, dev server, and frontend voice client are present there. The voice client and this branch's engine need a coordinated protocol before integration.
- **Garf / BRAIN:** pushed `origin/brain`; the predictor, threshold placeholders, and smoke tests are present there. Its `jq` dependency and record format need to be included in shared integration decisions.
- **All three:** schema version, prediction statuses/fields, thresholds, and voice transport/events need agreement before shared contracts change. Then open and review component PRs and coordinate `docker-compose.yml` integration.

## Next steps

1. Get the shared record and voice transport contracts settled with Omar and Garf.
2. Add SENSES threshold alerts and the team-selected VM extra metric against the agreed config.
3. Open and review the component PRs; then integrate the services in Docker Compose.
4. Supply approved local voice models and exercise the complete stack on the target Linux/VM environment.
