# Tasks and handoff

## Completed in this initialization

- Created initial Garf Brain predictor, shared threshold placeholder, and project skeleton.
- Initial BRAIN implementation committed and pushed on `brain` as `1bfa758`.
- End-to-end smoke test passed in WSL using four synthetic rising-CPU records: the Brain appended a valid warning prediction with reason, metric values, threshold, and horizon.
- Updated the predictor to use timestamp-based linear regression and clamp percentage projections to 0–100% after the synthetic trend exposed over-range estimates.
- After fixing an AWK quoting issue, WSL `bash -n` and end-to-end smoke test passed again; the latest synthetic CPU warning projection is correctly capped at 100%.
- Added an isolated Brain smoke-test script for insufficient history, clear conditions, and a bounded rising-CPU warning.
- Developer ran `bash brain/brain/test-predict.sh` in WSL; insufficient-data, clear, and CPU, memory, disk-free-space, and temperature warning cases all passed.
- Expanded the isolated smoke suite to cover each configured metric warning path.
- Added a versioned prediction JSON Schema and smoke assertions for required shared-record fields.
- Developer reran the expanded suite in WSL after adding schema assertions; all six cases passed.
- Developer reran all six WSL smoke cases after centering regression timestamps; all passed.
- Added validation for configured threshold ranges and an isolated invalid-config smoke check.
- Inspected GitHub branches through the repository API: `brain` (`1bfa758`), `face` (`6ad5c2d`), `senses` (`3afbb24`), and `main` (`3e556c1`). The `senses` branch also contains Guard Dog and voice foundations; no separate `guard-dog` branch exists.
- Confirmed there are no pull requests yet; teammate branches have not been merged into `main`.
- Reviewed pushed `face` and `senses` branches via GitHub API. BRAIN now tolerates the SENSES integer metric schema version while emitting the agreed string version; prediction output adds `related_metrics` and FACE-compatible `normal`/`warning` statuses.
- Added a non-root Brain Docker image with jq and the agreed shared data/config paths.

## Remaining

- Calibrate thresholds from member stress diaries.
- Coordinate API and Docker integration with component owners.
- Coordinate a shared Compose update with Omar to build `brain/Dockerfile`; review schema-version and prediction-status differences with Ziad and Omar before merging branches.
- Re-run WSL Brain smoke suite after integration-compatibility changes.
- Implement and connect SENSES, GUARD DOG, and FACE in their owner branches.
- Finish required evidence pack, report, and end-to-end verification.

## Known issues

- `bash -n brain/brain/predict.sh` passed in WSL (reported by the developer on 2026-12-15).
- Local validation: prediction schema and thresholds JSON parse successfully; WSL shell suite is pending after the latest branch-compatibility changes.
- Validate predictor behavior with real stress diary measurements; current tests use synthetic data.
- Values in threshold config are placeholders, not measured recommendations.
- FACE's current Compose service uses bare `debian:bookworm-slim` and mounts Brain scripts without installing `jq`; it must be changed to build `brain/Dockerfile` before Compose integration can run.
- SENSES schema currently declares numeric `schema_version: 1`; agreed convention and FACE schemas use string `"1.0"`. BRAIN accepts both on input temporarily and emits `"1.0"`.

## Next step

Run the updated Brain smoke suite, coordinate the shared Compose/schema integration, then review predictions against representative stress diary history.
