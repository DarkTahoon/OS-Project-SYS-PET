# Changelog

## [Unreleased] — `face` branch (2026-12-15)
### Added
- `web/face/` UI preserving the 3D pyramid (`web/face/assets/pyramid-original.html`), Eye of Horus SVG, 7 mood themes, live metrics, last 5 alerts, Brain/Guard Dog panels, 1-hour HTML report (`web/face/report.html`), and Voice UI WebSocket client (`/api/v1/voice`).
- `web/Dockerfile` and `web/nginx.conf` (non-root `nginx` on port `8080`, read-only friendly).
- `shared/schemas/` JSON schemas for `metrics`, `security-event`, `prediction`, and `alert`.
- `INTEGRATION.md`, `DESIGN.md`, `TASKS.md`, and `AI_LOG.md`.
