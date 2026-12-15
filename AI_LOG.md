# AI Use Log

## 2026-12-15

- Tool: Codex (GPT-6).
- Asked: Inspect the Project 12 SysPet assignment and begin Ziad's assigned work using the shared project conventions.
- Kept: JSON Lines schemas with UTC timestamps, separated SENSES/GUARD DOG/voice boundaries, configurable thresholds and wake word, and documented interfaces.
- Generated or drafted: initial Bash collector, Bash Guard Dog monitor, Python transcript command router, and project documentation.
- Human review needed: verify the implementation, thresholds, voice engine selection, and interface compatibility on the team's Linux environment before claiming features complete.
- Follow-up: researched local wake detection, offline streaming recognition, and speech synthesis. Added an opt-in openWakeWord/Vosk/eSpeak NG adapter with local model paths and no runtime model download. Model licensing, Linux architecture support, resource use, and microphone accuracy still require review on the project target.
- Follow-up: added CPU-named hwmon temperature discovery, configurable auth-log fallback paths, and explicit single-pipeline WebSocket lifecycle documentation.
- Follow-up: hardened spoken response formatting so absent and invalid measurements are not presented as real values, and recorded the FACE/BRAIN commits needed for integration.
- Follow-up: added isolated tests for SENSES JSONL records, all four GUARD DOG event sources, and voice command routing. Ran them in Ubuntu WSL; all passed. Reviewed the pushed FACE and BRAIN branches and recorded unresolved shared-contract differences for team coordination.
- Follow-up: reviewed the latest FACE and BRAIN commits, aligned Ziad's shared record producers and schemas with their `"1.0"` version contract, implemented SENSES threshold alerts, and recorded the remaining Compose, threshold-file mount, VM-extra-metric, and PTT integration work.
- Follow-up: added voice-pipeline lifecycle checks for disabled audio input, missing local models, shutdown cleanup, and invalid wake thresholds.
