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
- Latest inspected GitHub heads: `brain` (`e3dfab2`), `face` (`53bda93`), `senses` (`8e9f518`), and `main` (`3e556c1`). Ziad's `senses` branch includes Guard Dog and voice foundations; no separate `guard-dog` branch is currently published.
- No pull requests are open and component branches have not been merged into `main`.
- Reviewed pushed `face` and latest `senses` branches via GitHub API. Ziad's latest commit aligns SENSES and shared schemas to string version `"1.0"`; BRAIN retains legacy integer-input tolerance, emits `"1.0"`, and matches the shared prediction fields/statuses.
- Removed BRAIN's duplicate local prediction schema; BRAIN now references the shared schema owned in `shared/schemas/`.
- Added a non-root Brain Docker image with jq and the agreed shared data/config paths; latest FACE Compose now builds it and mounts shared thresholds and local models.
- Recorded team decision: pet name Ram-Sys; wake phrase is written `ram-sys` and pronounced “Ramses.” Added `.env.example` and documented pending local model paths.
- Removed BRAIN's duplicate local prediction schema; BRAIN now references the shared schema owned in `shared/schemas/`.
- Latest BRAIN commits `a642cb8`, `bf42fbe`, `97c6aed`, and `e3dfab2` are pushed to `origin/brain`.
- Developer reran the updated WSL suite after contract changes: insufficient-history, clear, CPU, memory, disk, temperature, and invalid-config cases all passed.
- Commit `a642cb8` was pushed to `origin/brain` and verified through the GitHub API.

## Remaining

- Calibrate thresholds from member stress diaries.
- Open and review component PRs; merge only after teammate review.
- Select compatible local models for the `ram-sys` wake phrase (spoken “Ramses”) and Vosk; set their real file paths in `.env`.
- Choose and document a VM fallback metric for Feverish mood.
- Reconcile the shared record version documentation (`"1.0"` is the selected standard; FACE integration docs currently allow both `1` and `"1.0"`).
- Calibrate thresholds using real stress diary measurements and complete evidence materials.
- Run Compose and end-to-end validation after PR integration.
- Finish required evidence pack, report, and end-to-end verification.

## Known issues

- `bash -n brain/brain/predict.sh` passed in WSL (reported by the developer on 2026-12-15).
- Local validation: prediction schema and thresholds JSON parse; updated WSL smoke suite passes (developer-reported).
- Validate predictor behavior with real stress diary measurements; current tests use synthetic data.
- Values in threshold config are placeholders, not measured recommendations.
- Voice wake phrase is selected but compatible local model files are not yet supplied; phrase configuration alone does not enable wake detection.
- The latest branch heads are pushed but still need PR review and merge before full Compose validation.

## Next step

Open and review PRs, coordinate the VM fallback metric, supply local voice models, then run the integrated Compose stack and validate against stress diary history.
