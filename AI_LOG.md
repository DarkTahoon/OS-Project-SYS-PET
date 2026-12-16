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

## Session 2 — 2026-12-16 (Omar — `face` / `final-version-1`)
- **AI Tool:** Antigravity (Gemini)
- **Significant Prompts & Iterations:**
  1. Integrated Ziad's (`senses`, `guard-dog`, `voice`) and Garf's (`brain`) branches and finalized Docker Compose (`collector`, `guard`, `brain`, `web`).
  2. Set the creature/wake word to **Ram-Sys** (`Ramses`), added wake/confirmation chimes, offline Vosk whole-word command matching, and Windows host scripts (`start-syspet.ps1`, `windows-host-metrics.ps1`, `focus-brave.ps1`) for real Windows CPU/RAM/Disk/Network/Temperature metrics and Brave window minimize/restore.
  3. Added `"report"`, `"minimize"`, `"close"`, and `"enlarge"` voice commands and trusted port `8080` in Guard Dog so SysPet's own server does not trigger false security alerts.
  4. Redesigned the UI into a daytime Three.js 3D Egyptian temple sanctuary (`web/face/js/temple-3d.js`) with 8 wider carved-sandstone obelisks, glowing hieroglyphic fill levels, wind-rippled dunes, and a painterly desert sky.
  5. Matched the CSS 3D pyramid (`web/face/css/pyramid.css`) to the obelisks with a golden capstone and carved sandstone grain across all 7 moods, grounded it onto the central 3D dais with directional + contact shadows, lowered the thought bubble, and unified all HUD panels and the 1-hour report modal with translucent bronze-sandstone styling.
- **What was kept & verified:**
  - All 8 FACE mood evaluation tests pass (`node tests/face-moods.test.mjs`).
  - Fallback branches (`face-daytime-fallback`, `face-temple-v2-fallback`) and `final-version-1` branch pushed to GitHub.
