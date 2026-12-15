# SysPet — Integration & API Contracts

This document defines the agreed data files, HTTP/SSE/WebSocket endpoints, and Docker integration details across **SENSES**, **BRAIN**, **GUARD DOG**, **VOICE**, and **FACE**.

---

## 1. Shared Runtime Data (`data/`)

All timestamps are UTC RFC 3339 (`YYYY-MM-DDTHH:MM:SSZ`). Every record is one complete JSON object per line (JSON Lines) with `schema_version: 1` (or `"1.0"`), `timestamp`, `host`, and `type`.

| File | Producer | Consumers | Schema |
| :--- | :--- | :--- | :--- |
| `data/metrics.jsonl` | SENSES (`collector`) | BRAIN, Web API | [metrics.schema.json](shared/schemas/metrics.schema.json) |
| `data/security-events.jsonl` | GUARD DOG (`guard`) | Web API | [security-event.schema.json](shared/schemas/security-event.schema.json) |
| `data/predictions.jsonl` | BRAIN (`brain`) | Web API | [prediction.schema.json](shared/schemas/prediction.schema.json) |
| `data/alerts.jsonl` | SENSES / GUARD / BRAIN | Web API | [alert.schema.json](shared/schemas/alert.schema.json) |

---

## 2. Web HTTP & SSE Contract (`/api/v1/`)

Served by `web/server.py` (`aiohttp`) and consumed by `web/face/js/data-client.js` and `web/face/js/report.js`:

- `GET /api/v1/config` — Returns runtime thresholds (loaded from `shared/config/thresholds.json`) and `wakeWordPlaceholder`.
- `GET /api/v1/metrics?limit=30` (or `?window=1h` for `report.html`) — Returns an array of `metrics` JSON records.
- `GET /api/v1/alerts?limit=20` — Returns an array of `alert` JSON records (UI displays the last 5).
- `GET /api/v1/predictions?limit=5` — Returns an array of `prediction` JSON records.
- `GET /api/v1/security-events?limit=10` — Returns an array of `security_event` JSON records.
- `GET /api/v1/events` — Server-Sent Events (SSE) stream pushing new `metrics`, `alert`, `prediction`, and `security_event` JSON objects as `data: {...}\n\n`.

---

## 3. Voice WebSocket Contract (`/api/v1/voice`)

Boundary between **Ziad (Voice Processing)** and **Omar (Voice UI)** in `web/face/js/voice-ui.js`:

- **UI → Voice Module:**
  - First JSON message on WebSocket open: `{ "type": "audio.config", "sample_rate_hz": 16000, "channels": 1, "encoding": "pcm_s16le" }`.
  - Binary frames: mono 16 kHz signed 16-bit little-endian PCM audio chunks (sent **only** while continuous Voice is enabled or **Hold to Talk (PTT)** is pressed).
  - Closing the WebSocket stops the engine (`pipeline.stop()`) and releases the microphone.
- **Voice Module → UI (JSON events with `type` and `timestamp`):**
  - `voice.status`: `{ "type": "voice.status", "status": "disabled|listening|recognizing|ready", "timestamp": "<UTC>" }`
  - `voice.wake_detected`: `{ "type": "voice.wake_detected", "wake_word": "...", "timestamp": "<UTC>" }`
  - `voice.command_recognized`: `{ "type": "voice.command_recognized", "command": "status|security|predictions|cpu|memory|temperature|disk|network", "command_text": "...", "response_text": "...", "timestamp": "<UTC>" }`
  - `voice.command_unrecognized`: `{ "type": "voice.command_unrecognized", "command_text": "...", "response_text": "...", "timestamp": "<UTC>" }`
  - `voice.response`: `{ "type": "voice.response", "response_text": "...", "audio_format": "audio/wav", "audio_base64": "...", "timestamp": "<UTC>" }`
  - `voice.error`: `{ "type": "voice.error", "message": "...", "timestamp": "<UTC>" }`

---

## 4. Docker Services (`docker-compose.yml`)

| Service | Owner | Dockerfile | Ports | Shared Mounts |
| :--- | :--- | :--- | :--- | :--- |
| `collector` | Ziad | `collector/senses/Dockerfile` | — | `syspet_data:/data`, `./shared/config:/app/shared/config:ro`, `/proc:/host/proc:ro`, `/sys:/host/sys:ro`, `/:/host/rootfs:ro` |
| `guard` | Ziad | `guard/guarddog/Dockerfile` | host net/pid | `syspet_data:/data`, `/var/log/auth.log:/var/log/auth.log:ro` |
| `brain` | Garf | `brain/Dockerfile` | — | `syspet_data:/data`, `./shared/config:/app/shared/config:ro` |
| `web` | Omar | `web/Dockerfile` | `8080:8080` | `syspet_data:/data:ro`, `./shared/config:/app/shared/config:ro`, `./models:/app/models:ro` |
