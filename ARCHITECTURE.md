# Architecture

SysPet has four independently owned components: SENSES writes measurements,
GUARD DOG writes security events, BRAIN analyzes measurement history, and FACE
serves the browser UI and report. Services exchange records through the shared
`data/` directory using JSON Lines. Components must consume documented records,
not each other's internal scripts.

The initial Brain implementation reads `data/metrics.jsonl`, applies shared
threshold configuration, and appends `data/predictions.jsonl`. Docker service
and HTTP integration details remain to be completed jointly in `INTEGRATION.md`.
