# SysPet — Decision Log

Document the options considered, the team's choice, and why for each main component.

---

## 1. FACE (`web/face/`)
- **Options:** (a) Replace the supplied pyramid with a Three.js/WebGL scene; (b) Preserve the supplied HTML/CSS 3D pyramid and integrate an SVG Eye of Horus + CSS custom properties.
- **Choice:** Preserved the supplied HTML/CSS 3D pyramid (`web/face/css/pyramid.css`) with CSS variables and an SVG Eye of Horus inside `.face.front`.
- **Why:** Keeps zero external dependencies (per assignment no-framework rule), preserves the team's existing 3D rotation geometry, and makes mood theming and live TA changes straightforward.

## 2. Shared Data Format
- **Options:** CSV with header vs. JSON Lines (`.jsonl`).
- **Choice:** JSON Lines (`data/*.jsonl`) with UTC RFC 3339 timestamps and `schema_version: "1.0"`.
- **Why:** Eliminates column-index fragility between Bash (`SENSES`/`BRAIN`/`GUARD DOG`) and JavaScript (`FACE`) while staying append-only and line-oriented.

## 3. Feverish VM Fallback
- **Choice:** When `temperature.celsius` is `null`, use `memory.usage_percent >= 85` to trigger the Feverish mood.
- **Why:** Memory usage is already collected and remains available in virtualized environments that do not expose thermal sensors. The 85% cutoff is provisional and must be checked against team stress-diary measurements.
