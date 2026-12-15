# SysPet

SysPet turns system health into a responsive digital pet. The team ownership is:

- Ziad: SENSES, GUARD DOG, voice processing.
- Omar: FACE and voice interface.
- Garf: BRAIN.

The project uses the shared layout and JSON Lines contracts agreed by the team.
See `brain/brain/README.md` for the Brain component. Runtime records are kept
under `data/` and are not committed.

## Current state

The repository is being initialized from the assignment and shared conventions.
The Brain currently consumes `data/metrics.jsonl`, reads thresholds from
`shared/config/thresholds.json`, and appends predictions to
`data/predictions.jsonl`. Other components and integration are pending their
owners' contributions.
