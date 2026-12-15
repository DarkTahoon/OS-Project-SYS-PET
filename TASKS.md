# SysPet — Tasks & Session Handoff

## Current Branch
- `face` (Omar — FACE & Voice UI)

## Completed (FACE)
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

## Next Integration Steps (PRs & Full Compose)
1. Open & merge PRs on GitHub: `senses` -> `main`, `brain` -> `main`, and `face` -> `main`.
2. Note for `brain` service in `docker-compose.yml`: Garf's `brain/brain/predict.sh` requires `jq` and `gawk`; add a `brain/Dockerfile` (or install `jq gawk` in `brain` image) if `debian:bookworm-slim` doesn't include `jq`.
3. Run `docker compose up --build` after merging all 3 branches into `main`, then collect `evidence/stress-diary/` and `evidence/bug-stories.md`.
