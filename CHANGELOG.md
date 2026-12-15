# Changelog

## Unreleased

- Added SENSES Linux metrics collection to JSON Lines.
- Added GUARD DOG checks for failed logins, new listening sockets, unallowlisted high-CPU processes, and optional file integrity.
- Added a configurable-wake-word voice command router and documented the shared WebSocket event boundary.
- Added JSON Schemas for shared runtime record types and a `.gitignore` for generated data and local state.
- Added the voice event schema and a separate response event for spoken-response integration.
- Added helpers for timestamped voice status and error events.
- Added a local openWakeWord/Vosk audio pipeline and eSpeak NG WAV synthesis adapter.
- Added the PCM configuration contract and voice dependency pins; model files stay external to Git.
- Added non-root Debian images for the SENSES and GUARD DOG components.
- Made SENSES host procfs, sysfs, and disk paths configurable for Compose bind mounts.
- Added `.dockerignore` exclusions for local runtime and repository data.
- Added CPU temperature discovery through CPU-named hwmon sensors and a configurable authentication log fallback path.
- Documented voice model lifecycle at WebSocket connect/disconnect to prevent duplicate model instances.
- Hardened spoken responses for missing or malformed system snapshot values.
- Improved Guard Dog login-log cursors and fixed integrity baselines to avoid duplicate events and trust-on-change behavior.
- Added configurable SENSES threshold alerts with single warning/recovery events.
- Standardized SENSES and GUARD DOG records and shared schemas on string schema version `"1.0"` to match FACE and BRAIN.
- Added initial architecture, design, integration, and task documentation.
