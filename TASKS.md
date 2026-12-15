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

- Open/review the component pull requests and merge only after teammate review.
- Integrate the `brain/Dockerfile` into the shared Compose service so the Brain's `jq` and `gawk` dependencies are present.
- Mount `shared/config/` read-only into the collector service so SENSES uses the shared threshold file in Compose.
- Coordinate the meaning and implementation of the UI's PTT controls; the current WebSocket handler ignores `ptt_start` and `ptt_stop` while wake-word streaming works.
- Choose and document the extra metric used for the Feverish mood when CPU temperature is unavailable in a VM.
- Mount the locally supplied wake-word and Vosk models into the Web container read-only.
- Select the configurable wake word and provide licensed local models for the voice demonstration.
- Calibrate thresholds from team stress diary data and complete the evidence pack, bug stories, decision log, and component-level validation.
- Run `docker compose up --build` and the end-to-end checks after the shared branches are reviewed and integrated.

## Known limits

- The local `senses` branch does not contain the separately pushed FACE or BRAIN implementations. Latest fetched heads are `origin/face` (`6ad5c2d`) and `origin/brain` (`a642cb8`); neither is merged into `main` yet.
- FACE and BRAIN now use the shared string record version `"1.0"`; SENSES, GUARD DOG, and the local record schemas have been aligned to that convention.
- The FACE code now sends `audio.config` followed by raw mono PCM and handles the `voice.*` event names used by the voice engine. The current integration document on `origin/face` still describes the older MediaRecorder protocol and needs to be synchronized.
- The WebSocket handler currently ignores PTT control JSON. Wake-word detection is connected; push-to-talk semantics are not.
- Voice processing requires locally supplied wake-word and Vosk models and the eSpeak NG executable. Compose installs eSpeak NG, but does not mount the local speech models into the Web container.
- The latest Compose file uses `debian:bookworm-slim` directly for BRAIN instead of the newly pushed `brain/Dockerfile`, so the service lacks its required `jq` and `gawk` packages.
- The latest Compose file does not mount `shared/config/` into SENSES, so its committed threshold defaults work but edits to the shared file will not reach the collector.
- SENSES and GUARD DOG smoke checks and voice-router unit tests passed in Ubuntu WSL. The Brain test suite could not run because `jq` is not installed in that WSL distro. Docker Compose could not be checked because Docker CLI is unavailable here.
- Authentication log access depends on host permissions. Temperature is null when no readable thermal zone exists.

## Remote branch review and integration blockers

- **Omar / FACE:** pushed `origin/face`; the UI, report, pyramid asset, API/SSE/voice WebSocket server, and Compose file are present there. The voice PCM/event contract matches the local engine; the branch's shared voice documentation needs updating.
- **Garf / BRAIN:** pushed `origin/brain`; the predictor now accepts SENSES records and emits the aligned prediction contract. Its Dockerfile, threshold placeholders, and smoke tests are present, but Compose still needs to build the new image.
- **Shared integration:** the team must select and document the VM extra metric. Component PRs need review before merge to `main`.

## Next steps

1. Get the shared record and voice transport contracts settled with Omar and Garf.
2. Add SENSES threshold alerts and the team-selected VM extra metric against the agreed config.
3. Open and review the component PRs; then integrate the services in Docker Compose.
4. Supply approved local voice models and exercise the complete stack on the target Linux/VM environment.
