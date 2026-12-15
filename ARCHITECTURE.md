# SysPet — Architecture

SysPet uses a decoupled, file-and-event-driven pipeline so all three developers can work independently without modifying each other's internals.

---

## System Diagram

```text
+-------------------+       data/metrics.jsonl       +-------------------+
|  SENSES (Ziad)    | -----------------------------> |   BRAIN (Garf)    |
|  collector/       |                                |   brain/          |
+-------------------+                                +-------------------+
         |                                                     |
         | data/metrics.jsonl                                  | data/predictions.jsonl
         | data/alerts.jsonl                                   v
         +-------------------+                       +-------------------+
                             |                       |                   |
+-------------------+        v                       v                   |
| GUARD DOG (Ziad)  | ---> [ Shared data/*.jsonl Volume ] <--------------+
| guard/            |   data/security-events.jsonl
+-------------------+                 |
                                      v
                        +---------------------------+
                        |   Web API & SSE / WS      |
                        |   /api/v1/*  /api/v1/voice|
                        +---------------------------+
                                      |
                                      v
                        +---------------------------+
                        |   FACE UI (Omar)          |
                        |   web/face/               |
                        |   3D Pyramid + Horus Eye  |
                        |   7 Moods + Report + Voice|
                        +---------------------------+
```

---

## Component Boundaries
1. **SENSES (`collector/senses/`):** Reads `/proc`, `/sys`, `df`, `free`, `uptime`, `ss`, `sensors` and appends `metrics` records to `data/metrics.jsonl`.
2. **GUARD DOG (`guard/guarddog/`):** Checks failed logins, listening ports, high-CPU processes, and file hashes (`sha256sum`), writing `security_event` records to `data/security-events.jsonl`.
3. **BRAIN (`brain/brain/`):** Analyzes `data/metrics.jsonl` using moving averages/trends and writes 30-minute `prediction` records with plain-language reasons to `data/predictions.jsonl`.
4. **FACE (`web/face/`):** Polls `/api/v1/*` and subscribes to SSE `/api/v1/events` to drive the 3D Pyramid of Horus, 7 mood states, live metrics, last 5 alerts, and the 1-hour HTML report.
5. **VOICE (`Ziad` backend ↔ `Omar` UI):** Connected via WebSocket `/api/v1/voice`. Audio is streamed only after explicit user permission; recognized commands emit `panel` targets that FACE navigates to automatically.
