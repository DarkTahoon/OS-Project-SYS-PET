# Changelog

## [Final Version 1] — `face` / `final-version-1` (2026-12-16)
### Added
- **3D Egyptian Temple Sanctuary (`web/face/js/temple-3d.js`, `web/face/vendor/three.module.min.js`):** Bundled local Three.js scene with 8 wider carved-sandstone obelisks arranged in a semicircle around a stepped central dais, golden pyramidion tips, per-metric glowing hieroglyphic fill (`uFillHeight`), procedural wind-rippled desert dunes, atmospheric horizon fog (`THREE.FogExp2`), and real-time directional shadows.
- **Grounded Sandstone Pyramid & Translucent Temple HUD (`web/face/css/pyramid.css`, `web/face/css/main.css`, `web/face/css/report.css`):** Unified all 7 moods with carved sandstone + golden capstone textures, grounded the pyramid flush onto the 3D dais with an invisible Three.js `shadowProxy`, lowered the thought bubble, and styled the topbar, obelisk plaques, bottom HUD, stats drawers, and 1-hour HTML report modal with matching translucent bronze-sandstone glass.
- **Offline `Ram-Sys` Voice & Windows Host Integration (`web/server.py`, `web/face/js/voice-ui.js`, `start-syspet.ps1`, `windows-host-metrics.ps1`, `focus-brave.ps1`):** Local Vosk wake-word (`Ram-Sys` / `Ramses`) and whole-word command recognition (`status`, `cpu`, `ram`, `disk`, `network`, `temperature`, `brain`, `danger`, `report`, `minimize`, `enlarge`, `close`) with distinct wake/confirmation chimes and Windows Brave restore/minimize support.
- **Fallback Branches:** Preserved `face-daytime-fallback` and `face-temple-v2-fallback`, and tagged/branched `final-version-1`.

## [Unreleased] — `face` branch (2026-12-15)
### Added
- `web/face/` UI preserving the 3D pyramid (`web/face/assets/pyramid-original.html`), Eye of Horus SVG, 7 mood themes, live metrics, last 5 alerts, Brain/Guard Dog panels, 1-hour HTML report (`web/face/report.html`), and Voice UI WebSocket client (`/api/v1/voice`).
- `web/Dockerfile` and `web/nginx.conf` (non-root `nginx` on port `8080`, read-only friendly).
- `shared/schemas/` JSON schemas for `metrics`, `security-event`, `prediction`, and `alert`.
- `INTEGRATION.md`, `DESIGN.md`, `TASKS.md`, and `AI_LOG.md`.
