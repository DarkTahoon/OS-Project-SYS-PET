# SysPet — Design Choices (`DESIGN.md`)

This document records the five team design choices required by the Operating Systems Project 12 specification.

---

## A. Log Format
- **Choice:** **JSON Lines (`.jsonl`)** with UTC RFC 3339 timestamps (`YYYY-MM-DDTHH:MM:SSZ`) and `schema_version: "1.0"`.
- **Files:** `data/metrics.jsonl`, `data/security-events.jsonl`, `data/predictions.jsonl`, `data/alerts.jsonl`.
- **Rationale:** Structured key-value fields prevent column-order bugs across Bash (`collector`/`guard`/`brain`) and browser JavaScript (`web/face/`), while remaining one-line-per-record for easy `tail`, `awk`, and `jq` processing.

---

## B. Mood Thresholds & Rationale
Initial configurable defaults in `web/face/js/config.js` (to be calibrated against team stress-diary measurements in `evidence/stress-diary/`):

| Mood | Trigger Condition | Default Threshold | Priority |
| :--- | :--- | :--- | :--- |
| **Scared** | Active Guard Dog security event (`severity != info/resolved`) | Any active event | 1 (Highest) |
| **Feverish** | CPU temperature high (or VM memory fallback when `celsius` is `null`) | `temp >= 75°C` (or `RAM >= 85%`) | 2 |
| **Tired** | CPU usage or 1-minute load average exceeds threshold | `CPU >= 70%` or `load.one >= 2.0` | 3 |
| **Hungry** | Any mounted disk usage exceeds threshold (low free space) | `disk.usage_percent >= 85%` | 4 |
| **Worried** | Brain predicts trouble within 30 minutes | `prediction.status` not `ok`/`normal` | 5 |
| **Sleeping** | Sustained low CPU activity for configured idle duration | `CPU <= 5%` for `300s` | 6 |
| **Happy** | All metrics below warning thresholds | Default | 7 |

---

## C. Creature Personality & Mood Faces
- **Creature:** **Ram-Sys** (pronounced *Ramses* — a play on *RAM* + *System*), a 3D golden Egyptian pyramid featuring the Eye of Horus on its front face.
- **Voice Wake Word:** `Ram-Sys`, pronounced “Ramses” (configurable via `SYSPET_WAKE_WORD`).
- **Mood Faces & Messages:**
  - **Happy** `(^_^)` — *"All systems calm inside the pyramid."*
  - **Tired** `(-_-)z` — *"The pyramid stones feel heavy. CPU or load is high."*
  - **Hungry** `(o_o)~` — *"Storage chambers are filling up. Feed me free disk space."*
  - **Feverish** `(>_<)` — *"Desert heat! CPU temperature (or VM memory pressure) is high."*
  - **Scared** `(O_O)!` — *"The Eye of Horus spotted suspicious activity!"*
  - **Worried** `(._.)?` — *"The Brain predicts a problem within the next 30 minutes."*
  - **Sleeping** `(u_u)` — *"The desert is quiet. Resting in low-activity mode."*

*(Credit for who drew/finalized each mood face will be recorded in `README.md` once all three teammates finalize their assigned faces.)*

---

## D. Extra / VM Fallback Metric
- **Metric:** Memory usage percentage (`memory.usage_percent >= 85%`) acts as the automatic fallback for **Feverish** inside VMs/containers where `temperature.celsius` is `null`.

---

## E. 1-Hour HTML Report Style
- Implemented in `web/face/report.html` + `web/face/css/report.css` + `web/face/js/report.js`.
- Includes 4 summary KPI cards (Samples, Avg CPU, Peak CPU, Avg RAM), an SVG dual-line trend chart (CPU % & RAM %), a printable hourly sample table, and `@media print` styling.
