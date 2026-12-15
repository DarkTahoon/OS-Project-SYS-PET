# Design decisions

## Log format

JSON Lines (`.jsonl`): one complete object per line, UTC RFC 3339 timestamps,
and `schema_version`, `timestamp`, `host`, and `type` on every record.

## Thresholds

Initial values are placeholders in `shared/config/thresholds.json`; calibrate
them from each member's stress diary before relying on them as team thresholds.

## Personality

Name: Ramses, a wordplay on RAM, written and pronounced `ram-sys`. The selected
voice wake phrase is `ram-sys`. Further speech style/personality details remain
for the team to define.

## Extra metric and mood

Pending team decision, informed by what the target VM or host can measure.

## Report style

Pending FACE owner decision. Assignment requires a styled last-hour HTML report
with at least one chart or table.

## Brain prediction method

Brain fits a linear trend against actual timestamps in a recent history
window, projects from the latest observation to the configured horizon, and
compares the result to configured warning thresholds. Percentage metrics are
bounded to 0–100%. It emits an explanation and labels insufficient history
explicitly. Thresholds and method need review against the team's measurements.
