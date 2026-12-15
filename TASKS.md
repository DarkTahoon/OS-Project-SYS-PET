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

## Remaining work

- Review shared schema and voice transport contract with Omar and Garf before UI/brain integration.
- Integrate the collector and Guard Dog into the coordinated Docker Compose configuration.
- Supply licensed local wake-word and Vosk models and connect the pipeline to the WebSocket handler.
- Install the pinned voice dependencies and eSpeak NG in the coordinated Web image.
- Connect the UI's microphone capture, live event display, panel routing, and WAV playback to the WebSocket boundary.
- Validate measurement output and event behavior on the target Linux/VM environment; calibrate thresholds from stress diary data.
- Inspect and integrate the supplied pyramid assets when available.
- Complete evidence pack, bug stories, decision log, and component-level validation.

## Known limits

- This checkout did not contain supplied pyramid assets or other component implementations.
- Voice processing code requires locally supplied model files and the eSpeak NG executable; neither model files nor the WebSocket server handler are included yet.
- Browser microphone capture and playback integration belong to the Web component and are not yet connected.
- Authentication log access depends on host permissions. Temperature is null when no readable thermal zone exists.
- The scripts have not yet been exercised on the target Linux environment.

## Waiting on teammate commits

- **Omar / FACE:** commit the Web service and frontend integration that hosts `/api/v1/voice`, opens the socket after microphone permission, sends the agreed PCM format, consumes voice events, routes panels, and plays WAV responses. Pyramid and Eye of Horus assets are also needed for full UI integration.
- **Garf / BRAIN:** commit the prediction producer using `shared/schemas/prediction.schema.json` and expose the current prediction reason for voice status responses.
- Once these branches are available, integrate them with Docker Compose and connect the agreed API and data boundaries. Keep the voice engine single-instance within the Web service.

## Next steps

1. Review the shared data and voice contracts with the other component owners.
2. Run the collector and Guard Dog on the Linux target, inspect their records, and fix environment-specific issues.
3. Supply approved local model files, then connect and exercise the voice WebSocket pipeline on the target environment.
