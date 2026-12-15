# AI Usage Log — SysPet

Record all AI assistance honestly: tool used, what was asked, what was kept, and what was modified/reviewed by the team.

## Session 1 — 2026-12-15 (Omar — `face` branch)
- **AI Tool:** Antigravity (Gemini)
- **What was asked:**
  1. Review the master project prompt, Project 12 PDF, existing `Pyramid test.html`, and shared team conventions.
  2. Propose and implement the `web/face/` UI architecture (Eye of Horus integration, 7 moods, live metrics, last 5 alerts, Brain/Guard Dog panels, 1-hour HTML report, Voice UI WebSocket client, and non-root `web/Dockerfile`).
- **What was kept:**
  - Modular vanilla JS structure (`config.js`, `moods.js`, `pyramid-view.js`, `data-client.js`, `panels.js`, `voice-ui.js`, `report.js`, `app.js`).
  - Preserved 3D pyramid CSS geometry from `Pyramid test.html` with CSS variables for the 7 moods and SVG Eye of Horus.
  - Non-root `nginx:1.27-alpine` Dockerfile listening on port `8080`.
- **What was modified / verified by developer:**
  - Verified all JS modules pass `node --check` and all 8 mood evaluation tests pass (`node tests/face-moods.test.mjs`).
  - Iteratively redesigned UI per Omar's feedback: centered forward-facing 3D pyramid on right watching stats, removed rotation and vitals overlay, added thought bubbles, expressive mood motions, zero-scroll instant tabs, italic CPU/metric typography, and 1-hour report fallback.
  - Kept wake word as `[UNDECIDED]` placeholder per team decision.
  - Pending: integration testing with Ziad's (`senses`, `guard-dog`, `voice`) and Garf's (`brain`) services.
