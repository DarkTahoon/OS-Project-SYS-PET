# SysPet — Ram-Sys

SysPet's creature is **Ram-Sys**, a wordplay on RAM + System, pronounced
**“Ramses.”** The wake phrase is written/configured as `ram-sys` and spoken as
“Ramses.” SysPet turns system health into a responsive digital pet. The team
ownership is:

- Ziad: SENSES, GUARD DOG, voice processing.
- Omar: FACE and voice interface.
- Garf: BRAIN.

The project uses the shared layout and JSON Lines contracts agreed by the team.
See `brain/brain/README.md` for the Brain component. Runtime records are kept
under `data/` and are not committed.

Copy `.env.example` to `.env` before starting Compose to configure the selected
wake phrase. Compatible local wake-word and Vosk models still need to be
supplied and their paths set in `.env`.

## Feverish in VMs

When `temperature.celsius` is unavailable (`null`), memory usage at or above
85% triggers Feverish (`memory.usage_percent >= 85`). This metric is collected
on virtualized hosts without thermal sensors; the cutoff remains provisional
until checked against the team stress diaries.

## Mood Face Credits

Per-mood design credits are awaiting confirmation from the contributors. Add
each member next to the mood face they designed before Stage 1 sign-off.

## Current state

The `brain`, `face`, and `senses` component branches are pushed and await
reviewed pull requests; `main` has not yet been integrated. The Brain consumes
`data/metrics.jsonl`, reads thresholds from `shared/config/thresholds.json`,
and appends predictions to `data/predictions.jsonl`.
