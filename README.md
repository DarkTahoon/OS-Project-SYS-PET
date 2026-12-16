# SysPet — Ram-Sys (Pyramid of Horus)

**Operating Systems Project 12** · A living digital creature (**Ram-Sys**, pronounced *Ramses* — a play on *RAM* + *System*) that monitors real system health, detects security events, predicts upcoming issues, and responds to voice commands.

---

## Team & Component Ownership

| Developer | Branch(es) | Owned Components |
| :--- | :--- | :--- |
| **Ziad** | `senses`, `guard-dog` | **SENSES** (system monitoring), **GUARD DOG** (security monitoring), **VOICE** (backend voice recognition, command routing, spoken responses) |
| **Omar** | `face` | **FACE** (3D pyramid, Eye of Horus, 7 moods, live UI, 1-hour HTML report, Voice UI) |
| **Garf** | `brain` | **BRAIN** (historical analysis, 30-minute predictions & explanations) |

*All three members share responsibility for `INTEGRATION.md`, `DESIGN.md`, `docker-compose.yml`, testing, and pull-request reviews.*

### Mood Face Credits
- **Omar (`face`):** **Happy** `(^_^)`, **Scared** `(O_O)!`, **Sleeping** `(u_u)` + 3D Pyramid & Eye of Horus visual themes.
- **Ziad (`senses` / `guard-dog`):** **Tired** `(-_-)z`, **Feverish** `(>_<)`.
- **Garf (`brain`):** **Hungry** `(o_o)~`, **Worried** `(._.)?`.

---

## Quick Start

### Preview FACE Standalone (Mock or Local `data/*.jsonl`)
Run the zero-dependency Node server (serves `web/face/` plus `/api/v1/*` and SSE `/api/v1/events` from `data/*.jsonl`):
```bash
node web/dev-server.mjs
```
Then open `http://localhost:8080/index.html` (and `/report.html` for the 1-hour report).

### Run Full Stack (Docker)
1. *(Optional, for offline voice recognition)* Download `vosk-model-small-en-us-0.15` into `voice/models/vosk-model-small-en-us-0.15`.
2. Start all 4 containers:
   - **Linux / macOS:** `docker compose up --build`
   - **Windows (includes real Windows host metrics + minimized browser restore/minimize):**
     ```powershell
     powershell -ExecutionPolicy Bypass -File .\start-syspet.ps1
     ```
The web dashboard will be available at `http://localhost:8080`.

### Voice Commands (Wake Word: `Ram-Sys` / `Ramses`)
Say **"Ramses"** (plays a rising wake **ding**), then say any command (plays a distinct confirmation **chime** and opens the view):
- `status`, `cpu`, `ram`, `disk`, `network`, `temperature`, `brain`, `danger`, `report`, `minimize`, `enlarge`, `close` (closes the report modal or active obelisk drawer when open).

---

## Project Layout
- `collector/senses/` — Bash metric collectors (`SENSES`)
- `guard/guarddog/` — Security checks (`GUARD DOG`)
- `brain/brain/` — Historical trend & 30m prediction (`BRAIN`)
- `web/face/` — HTML/CSS/JS dashboard, 3D pyramid, Eye of Horus, report, Voice UI (`FACE`)
- `shared/schemas/` — Shared JSON Lines schemas
- `data/` — Shared runtime JSONL volume
- `evidence/` — Stress diary, bug stories, and decision log

---

## Troubleshooting & Resolved Errors
- **`ERROR: No matching distribution found for tflite-runtime` during `web` Docker build:** `openwakeword` requires `tflite-runtime`, which lacks Linux wheels for Python 3.12. Fixed by using `python:3.11-slim` in `web/Dockerfile`.
- **`: invalid option name ... line 2: set: pipefail` in `collector` / `guard`:** Git on Windows checked out `.sh` files with `CRLF` (`\r\n`). Fixed by adding `.gitattributes` (`*.sh text eol=lf`) and normalizing all `.sh` files to `LF`.
- **`guard-1 | wc: 'standard input': Is a directory` on Windows Docker Desktop:** When `/var/log/auth.log` does not exist on the host, Docker creates an empty directory at the mount target. Fixed in `guard/guarddog/monitor.sh` by checking `-f "$AUTH_LOG_PATH" && -r "$AUTH_LOG_PATH"`.
- **Flat 2D pyramid / empty `Waiting for metrics...` in UI:** CSS `filter: drop-shadow` on `.pyramid` flattened `transform-style: preserve-3d` (moved glow to `.pyramid-stage::after`), and `data-client.js` now falls back to mock preview when `/api/v1/metrics` returns `[]`.
- **`NameError: name 're' is not defined` in `web/server.py`:** Restoring `web/server.py` omitted `import re`; added `import re` and WebSocket frame error isolation.

*(Full error stories and root causes are also recorded in `evidence/bug-stories.md`.)*
