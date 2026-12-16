# SysPet — Tasks & Session Handoff

## Current Branch
- `face` (Unified integration of `senses`, `guard-dog`, `brain`, `voice`, `face`, and `docker-compose.yml` — ready to merge into `main` via PR)

## Completed (Full Stack)
- **SENSES (`collector/senses/`):** `collect.sh`, `Dockerfile`, threshold alerts, and `test-collect.sh`.
- **GUARD DOG (`guard/guarddog/`):** `monitor.sh`, `Dockerfile`, and `test-monitor.sh`.
- **BRAIN (`brain/brain/`):** `predict.sh`, `Dockerfile`, `shared/config/thresholds.json`, and `test-predict.sh`.
- **VOICE (`voice/`):** Local `LocalVoicePipeline` (openWakeWord + Vosk + `espeak-ng`), `command_router.py`, `speech_synthesis.py`, and Python tests.
- **3D Pyramid & Eye of Horus (`web/face/index.html`, `web/face/css/pyramid.css`):**
  - Preserved original 3D pyramid in `web/face/assets/pyramid-original.html`.
  - Centered forward-facing 3D pyramid on the right side watching the statistics, with orbital aura rings and floating thought bubbles above the apex.
  - Integrated animated SVG Eye of Horus (multi-stop jewel iris, blinking, leftward gaze, per-mood eye expressions).
  - Implemented all 7 moods (`happy`, `tired`, `hungry`, `feverish`, `scared`, `worried`, `sleeping`) with distinct motions, colors, ASCII faces, thought icons, and VM memory fallback (`temperature.celsius === null`).
- **Zero-Scroll Tabbed Dashboard (`web/face/css/main.css`, `web/face/js/panels.js`):**
  - Instant-switch tabs (`Status`, `CPU`, `RAM`, `Disk`, `Network`, `Temperature`, `Brain`, `Danger`) with per-metric accent colors and italic metric typography.
  - Displays live metrics, last 5 alerts, Brain 30m predictions, Guard Dog security events, and recent measurements.
- **1-Hour HTML Report (`web/face/report.html`, `web/face/css/report.css`, `web/face/js/report.js`):**
  - Summary KPI cards, SVG CPU/RAM trend chart, printable hourly sample table, and mock/live fallback.
- **Voice UI (`web/face/js/voice-ui.js`):**
  - Compact Voice bar with mic opt-in, pointer/touch Push-to-Talk, WebSocket `/api/v1/voice` client, and automatic tab navigation on `command_recognized`.
- **Server, Docker & Shared Contracts:**
  - `web/server.py` (`aiohttp`) serving `web/face/`, `/api/v1/*`, SSE `/api/v1/events`, and `/api/v1/voice` WebSocket bridged to Ziad's `voice/audio_pipeline.py` (`LocalVoicePipeline`).
  - Zero-dependency `web/dev-server.mjs` for local Node preview without Python dependencies.
  - Non-root `web/Dockerfile` (`python:3.12-slim` + `espeak-ng`, UID `10001`, port `8080`) and root `docker-compose.yml` (`collector`, `guard`, `brain`, `web` sharing `syspet_data` volume).
  - Shared JSON schemas (`shared/schemas/*.json`), `README.md`, `ARCHITECTURE.md`, `DESIGN.md`, `INTEGRATION.md`, `CHANGELOG.md`, `AI_LOG.md`, `evidence/` templates, and `tests/face-moods.test.mjs` (passing).

## Final Handoff (Final Version 1)
1. Saved as branch `final-version-1` (matching `face`), with fallback branches `face-daytime-fallback` and `face-temple-v2-fallback` preserved on GitHub.
2. Open/merge the Pull Request `face` -> `main` on GitHub when ready.
3. Run `docker compose up --build` (or `powershell -ExecutionPolicy Bypass -File .\start-syspet.ps1` on Windows) and hard-refresh `http://localhost:8080`.
4. Next phase: walkthrough & explanation of each component, followed by TA live-modification readiness.
