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
- All 7 mood faces (`happy`, `tired`, `hungry`, `feverish`, `scared`, `worried`, `sleeping`) are defined in `DESIGN.md` and `web/face/js/moods.js`.
- Per-mood design credits still need confirmation from the contributors; add each member beside the mood face they designed before Stage 1 sign-off.

### Feverish in VMs
- When `temperature.celsius` is unavailable (`null`), **memory usage at or above 85%** triggers the Feverish mood (`memory.usage_percent >= 85`). Memory usage is already collected in virtualized environments, so it provides a sensor-independent fallback.
- The 85% cutoff is provisional and should be checked against the team's stress diaries.

---

## Quick Start

### Preview FACE Standalone (Mock or Local `data/*.jsonl`)
Run the zero-dependency Node server (serves `web/face/` plus `/api/v1/*` and SSE `/api/v1/events` from `data/*.jsonl`):
```bash
node web/dev-server.mjs
```
Then open `http://localhost:8080/index.html` (and `/report.html` for the 1-hour report).

### Run Full Stack (Once Integrated)
```bash
docker compose up --build
```
The web dashboard will be available at `http://localhost:8080`.

---

## Project Layout
- `collector/senses/` — Bash metric collectors (`SENSES`)
- `guard/guarddog/` — Security checks (`GUARD DOG`)
- `brain/brain/` — Historical trend & 30m prediction (`BRAIN`)
- `web/face/` — HTML/CSS/JS dashboard, 3D pyramid, Eye of Horus, report, Voice UI (`FACE`)
- `shared/schemas/` — Shared JSON Lines schemas
- `data/` — Shared runtime JSONL volume
- `evidence/` — Stress diary, bug stories, and decision log
