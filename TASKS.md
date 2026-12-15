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
  - Zero-dependency `web/dev-server.mjs` (supports `/api/v1/*`, `?window=1h`, and SSE `/api/v1/events`).
  - Non-root `web/Dockerfile` and `web/nginx.conf` (port `8080`, `/tmp` temp paths).
  - Shared JSON schemas (`shared/schemas/*.json`), `README.md`, `ARCHITECTURE.md`, `DESIGN.md`, `INTEGRATION.md`, `CHANGELOG.md`, `AI_LOG.md`, `evidence/` templates, and `tests/face-moods.test.mjs` (8/8 passing).

## Waiting on Team Integration (Ziad & Garf)
1. **Ziad (`senses`, `guard-dog`, `voice`):**
   - `collector/senses/` writing `data/metrics.jsonl` and `data/alerts.jsonl`.
   - `guard/guarddog/` writing `data/security-events.jsonl`.
   - Voice backend WebSocket at `/api/v1/voice` + final wake word decision (replacing `[UNDECIDED]`).
2. **Garf (`brain`):**
   - `brain/brain/` reading `data/metrics.jsonl` and writing 30-minute predictions to `data/predictions.jsonl`.
3. **All Three (Shared):**
   - Create `docker-compose.yml` combining `collector`, `brain`, `guard`, and `web`.
   - Calibrate thresholds in `DESIGN.md` from team `evidence/stress-diary/` runs, credit mood faces in `README.md`, and open PRs to `main`.
