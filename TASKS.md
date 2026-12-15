# SysPet — Tasks & Session Handoff

## Current Branch
- `face` (Omar — FACE & Voice UI)

## Completed (FACE)
- Preserved original 3D pyramid in `web/face/assets/pyramid-original.html`.
- Built `web/face/index.html`, `web/face/css/pyramid.css`, and `web/face/css/main.css` with:
  - Preserved 3D pyramid geometry and hold-to-rotate controls scoped to `.pyramid-stage`.
  - Integrated SVG Eye of Horus + ASCII face inside `.face.front`.
  - Visual themes and animations for all 7 moods (`happy`, `tired`, `hungry`, `feverish`, `scared`, `worried`, `sleeping`).
- Implemented modular vanilla JS in `web/face/js/`:
  - `config.js` (configurable thresholds + `/api/v1/config` loader)
  - `moods.js` (7 mood definitions, ASCII faces, messages, priority evaluation with VM temp fallback)
  - `pyramid-view.js` (mood rendering + manual preview pills)
  - `data-client.js` (`/api/v1/*` + SSE `/api/v1/events` + schema-accurate mock fallback)
  - `panels.js` (live metrics, last 5 alerts, Brain 30m prediction, Guard Dog events, recent history, panel routing)
  - `voice-ui.js` (mic opt-in, push-to-talk, WebSocket `/api/v1/voice` client, status/command/error display)
  - `app.js` (bootstrap & state loop)
- Built 1-hour styled HTML report (`web/face/report.html`, `web/face/css/report.css`, `web/face/js/report.js`) with summary cards, SVG CPU/RAM trend chart, and sample table.
- Added non-root `web/Dockerfile` and `web/nginx.conf` (listening on port `8080`, `/tmp` temp paths for read-only compatibility).
- Added shared JSON schemas in `shared/schemas/` (`metrics`, `security-event`, `prediction`, `alert`).
- Drafted `INTEGRATION.md`, `DESIGN.md`, `CHANGELOG.md`, `README.md`, `ARCHITECTURE.md`, and `AI_LOG.md`.
- Initialized `evidence/` (`stress-diary/`, `bug-stories.md`, `decisions.md`).
- Added and passed 8 unit tests for all 7 moods + VM fallback in `tests/face-moods.test.mjs`.
- Added zero-dependency `web/dev-server.mjs` serving `web/face/`, `/api/v1/*`, and SSE `/api/v1/events` from `data/*.jsonl`.

## Remaining (FACE & Integration)
- Wire `/api/v1/` proxy upstream in `web/nginx.conf` and `docker-compose.yml` once backend service/port is finalized in `INTEGRATION.md`.
- Test live SSE (`/api/v1/events`) and Voice WebSocket (`/api/v1/voice`) once backend endpoints are running.
- Record team-measured thresholds in `DESIGN.md` and AI usage in `AI_LOG.md`.
- Open PR from `face` -> `main` for teammate review.

## Known Issues
- When backend `/api/v1/*` is not running, the UI automatically runs in `Mock Data` mode.
- `python` was not available in the sandbox test shell; live browser preview should be tested locally (e.g. `npx serve web/face` or VS Code Live Server).
