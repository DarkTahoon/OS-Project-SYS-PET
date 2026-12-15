# SysPet — Integration & API Contracts

This document defines the agreed data files, HTTP/SSE/WebSocket endpoints, and Docker integration details across **SENSES**, **BRAIN**, **GUARD DOG**, **VOICE**, and **FACE**.

---

## 1. Shared Runtime Data (`data/`)

All timestamps are UTC RFC 3339 (`YYYY-MM-DDTHH:MM:SSZ`). Every record is one complete JSON object per line (JSON Lines) with `schema_version: "1.0"`, `timestamp`, `host`, and `type`.

| File | Producer | Consumers | Schema |
| :--- | :--- | :--- | :--- |
| `data/metrics.jsonl` | SENSES (`collector`) | BRAIN, FACE API | [metrics.schema.json](shared/schemas/metrics.schema.json) |
| `data/security-events.jsonl` | GUARD DOG (`guard`) | FACE API | [security-event.schema.json](shared/schemas/security-event.schema.json) |
| `data/predictions.jsonl` | BRAIN (`brain`) | FACE API | [prediction.schema.json](shared/schemas/prediction.schema.json) |
| `data/alerts.jsonl` | SENSES / GUARD / BRAIN | FACE API | [alert.schema.json](shared/schemas/alert.schema.json) |

---

## 2. Web HTTP & SSE Contract (`/api/v1/`)

Consumed by `web/face/js/data-client.js` and `web/face/js/report.js`:

- `GET /api/v1/config` — Returns runtime thresholds and wake-word placeholder (`wakeWordPlaceholder`, `pollIntervalMs`, `thresholds`).
- `GET /api/v1/metrics?limit=30` (or `?window=1h` for `report.html`) — Returns an array of `metrics` JSON records.
- `GET /api/v1/alerts?limit=20` — Returns an array of `alert` JSON records (UI displays the last 5).
- `GET /api/v1/predictions?limit=5` — Returns an array of `prediction` JSON records.
- `GET /api/v1/security-events?limit=10` — Returns an array of `security_event` JSON records.
- `GET /api/v1/events` — Server-Sent Events (SSE) stream pushing new `metrics`, `alert`, `prediction`, and `security_event` JSON objects as `data: {...}\n\n`.

---

## 3. Voice WebSocket Contract (`/api/v1/voice`)

Boundary between **Ziad (Voice Processing)** and **Omar (Voice UI)** in `web/face/js/voice-ui.js`:

- **UI → Voice Module:**
  - Binary audio chunks from `MediaRecorder` (sent **only** after the user clicks Enable Voice and grants microphone permission).
  - Control JSON: `{ "type": "ptt_start" | "ptt_stop", "timestamp": "<UTC>" }`.
- **Voice Module → UI (JSON events with `type` and `timestamp`):**
  - `status`: `{ "type": "status", "state": "idle|listening|wake_detected|processing|speaking|error", "message": "...", "timestamp": "<UTC>" }`
  - `wake_word_detected`: `{ "type": "wake_word_detected", "wake_word": "...", "timestamp": "<UTC>" }`
  - `command_recognized`: `{ "type": "command_recognized", "command": "...", "raw_text": "...", "panel": "status|cpu|ram|disk|network|temperature|brain|danger", "timestamp": "<UTC>" }`
  - `spoken_response`: `{ "type": "spoken_response", "status": "speaking|done", "text": "...", "timestamp": "<UTC>" }`
  - `error`: `{ "type": "error", "message": "...", "timestamp": "<UTC>" }`

---

## 4. Docker Services (`docker-compose.yml` Integration Status)

| Service | Owner | Image / Build | Ports | Shared Mounts | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `web` | Omar | `./web/Dockerfile` (`nginx:1.27-alpine`, non-root `nginx`) | `8080:8080` | `./data:/data:ro` (pending backend proxy) | Dockerfile ready on `face` |
| `collector` | Ziad | `./collector` | — | `./data:/data` | Pending (`senses` branch) |
| `brain` | Garf | `./brain` | — | `./data:/data` | Pending (`brain` branch) |
| `guard` | Ziad | `./guard` | — | `./data:/data` | Pending (`guard-dog` branch) |
