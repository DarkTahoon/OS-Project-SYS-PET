# SysPet — Bug Stories

These stories record integration defects found during development. Where no
runtime screenshot was retained, the evidence is identified as code/contract
review rather than presented as a captured runtime failure.

## 1. Voice audio framing mismatch

- **Component:** FACE / VOICE integration
- **Owners:** Omar (voice UI) and Ziad (voice processing)
- **Error / observation:** The browser-side recorder protocol sent encoded
  `MediaRecorder` chunks while the voice pipeline contract required raw mono
  16 kHz signed 16-bit PCM. The backend could not interpret the encoded frames
  as the expected audio format. No runtime screenshot was retained.
- **Initial assumption:** Any browser audio binary frame could be passed to the
  voice engine.
- **Root cause:** The UI transport and Python engine disagreed about sample
  encoding and framing.
- **Fix:** The UI now sends an `audio.config` frame followed by PCM chunks, and
  the shared contract documents that format. See commit `28b971b`.
- **Verification evidence:** Voice router and pipeline lifecycle unit tests
  passed in WSL; full browser-to-engine microphone testing remains part of the
  integrated-stack check.

## 2. Metrics schema version mismatch

- **Component:** SENSES / GUARD DOG shared records
- **Owner:** Ziad
- **Error / observation:** The producers emitted numeric `schema_version: 1`
  while shared schemas required the string `"1.0"`, creating a record-contract
  mismatch. This was found by comparing producer output with the shared
  schemas; no screenshot was retained.
- **Initial assumption:** Integer version `1` and string version `"1.0"` were
  interchangeable.
- **Root cause:** JSON schema validation distinguishes numbers from strings.
- **Fix:** Producers and schemas now use `schema_version: "1.0"`. See commit
  `6f9dedd`.
- **Verification evidence:** SENSES and GUARD DOG smoke checks passed in WSL;
  emitted records were checked against the required contract fields.

## 3. PTT release during connection startup

- **Component:** FACE voice UI
- **Owner:** Omar (FACE)
- **Error / observation:** Code review found that releasing PTT before the
  microphone/WebSocket startup completed could leave the later-opened stream
  active after the button was released. No runtime screenshot was retained.
- **Initial assumption:** Pointer release would always stop a PTT session.
- **Root cause:** Startup was asynchronous, and the release handler only
  stopped an already-enabled session; a pending startup could complete later.
- **Fix:** The UI now cancels stale startup attempts, stops tracks when a PTT
  request was released before permission resolves, and only transmits PCM while
  PTT is held in PTT-only mode. See commit `a07b19e`.
- **Verification evidence:** Code-path review; browser/device runtime
  verification remains pending.

## 4. CSS `filter: drop-shadow` flattened 3D pyramid to 2D

- **Component:** FACE (`web/face/css/pyramid.css`)
- **Owner:** Omar (FACE)
- **Error / observation:** In the live browser preview, the 3D pyramid rendered as a flat 2D yellow triangle with low-contrast Eye of Horus markings, and the dashboard showed `Mode: Live SSE` with `Waiting for metrics...` when `data/metrics.jsonl` was empty.
- **Initial assumption:** The 3D CSS transforms (`rotateX`/`rotateY`) were miscalculated or the Eye SVG lacked opacity.
- **Root cause:** Applying `filter: drop-shadow(...)` on `.pyramid` forced the browser to flatten `transform-style: preserve-3d` into 2D; additionally, `/api/v1/metrics` returning `200 OK []` prevented `data-client.js` from seeding mock preview data.
- **Fix:** Removed `filter` from `.pyramid` (moved glow to `.pyramid-stage::after`), darkened Eye of Horus strokes, and updated `data-client.js` to show mock preview until live SSE records arrive. See commit `35322b3`.
- **Verification evidence:** Observed in browser screenshot; verified 3D pyramid rendering after fix.

## 5. `tflite-runtime` wheel build failure in `web/Dockerfile`

- **Component:** Docker / Web Voice Build (`web/Dockerfile`)
- **Owner:** Omar
- **Error / observation:** `docker compose up --build` failed at `[web 7/7]` with `ERROR: No matching distribution found for tflite-runtime<3,>=2.8.0; platform_system == "Linux"`.
- **Initial assumption:** `pip` inside `web/Dockerfile` had a network issue or missing build dependency.
- **Root cause:** `openwakeword==0.6.0` depends on `tflite-runtime`, which does not publish prebuilt Linux wheels for Python 3.12 (`python:3.12-slim`).
- **Fix:** Switched `web/Dockerfile` base image from `python:3.12-slim` to `python:3.11-slim`. See commit `731be83`.
- **Verification evidence:** Observed in `docker compose up --build` terminal output.

## 8. `NameError: name 're' is not defined` in `web/server.py`

- **Component:** VOICE / Web Server (`web/server.py`)
- **Owner:** Omar
- **Error / observation:** Sending voice commands over `/api/v1/voice` raised `NameError: name 're' is not defined` inside `_match_whole_command` and closed the WebSocket.
- **Root cause:** A rollback/merge of `web/server.py` omitted `import re` at the top of the file.
- **Fix:** Restored `import re` and wrapped WebSocket binary frame handling in error isolation.
- **Verification evidence:** Observed in browser console / server logs and verified voice command routing after fix.

## 9. Guard Dog flagging SysPet's own port `8080` as a security alert

- **Component:** GUARD DOG (`guard/guarddog/monitor.sh`)
- **Owner:** Omar & Ziad
- **Error / observation:** Every run of the stack immediately triggered `Scared` / `Worried` mood because `8080` (SysPet's own web server) appeared as a newly opened listening port.
- **Root cause:** `monitor.sh` treated all listening TCP ports not in the initial baseline equally, including the application's own `PORT=8080`.
- **Fix:** Added port `8080` to the trusted listening-port allowlist so SysPet's own web port does not raise false alerts while other unexpected ports still trigger alerts.
- **Verification evidence:** Verified `DANGER: 0` in live dashboard when only port `8080` is listening.

## 10. Middle contact-shadow smudge & dais clipping on the 3D Pyramid

- **Component:** FACE (`web/face/css/pyramid.css`, `web/face/css/main.css`, `web/face/js/temple-3d.js`)
- **Owner:** Omar
- **Error / observation:** The CSS 3D pyramid appeared to clip through the front of the 3D dais, `Tired` mood overrode the sandstone look with flat muddy brown, and a dark horizontal smudge appeared across the middle of the pyramid's front face.
- **Root cause:** `.center-pyramid-wrap` (`translate(-50%, -78%)`) positioned the pyramid base below `daisAnchor`, mood rules overwrote the sandstone gradients, and `.pyramid-stage::after` painted after `.pyramid` in stacking order, drawing the floor shadow on top of the front face.
- **Fix:** Unified all 7 moods with carved sandstone + golden capstone textures, aligned `.center-pyramid-wrap` flush onto the dais (`calc(-100% + 52px)`), moved the contact shadow to `.pyramid-stage::before` (`z-index: 1`) behind `.pyramid` (`z-index: 2`), and added an invisible Three.js `shadowProxy` for real directional shadows.
- **Verification evidence:** Verified in browser screenshots across `Happy`, `Hungry`, and `Sleeping` moods.

## 11. Cached `report.css` hiding translucent styling inside `#report-frame`

- **Component:** FACE (`web/face/report.html`, `web/face/css/report.css`, `web/face/index.html`)
- **Owner:** Omar
- **Error / observation:** After updating `report.css` to transparent bronze glass, the 1-Hour Report modal still rendered the old opaque dark-blue stylesheet inside the `<iframe>`.
- **Root cause:** The browser cached `css/report.css` (and the iframe lacked `allowtransparency="true"` / `html` transparent background).
- **Fix:** Added `allowtransparency="true"` on `#report-frame`, cache-buster `?v=final1` on `report.css`, and `html, body { background: transparent !important; }`.
- **Verification evidence:** Code-path verified; requires container rebuild (`docker compose up --build`) and hard refresh (`Ctrl+Shift+R`).

## 6. Windows CRLF line endings breaking `set -euo pipefail` in Linux containers

- **Component:** Docker / SENSES & GUARD DOG (`collector/senses/collect.sh`, `guard/guarddog/monitor.sh`)
- **Owner:** Omar (Windows Docker integration)
- **Error / observation:** `collector-1` and `guard-1` exited with code `2` in a restart loop, printing `: invalid option name...: line 2: set: pipefail`.
- **Initial assumption:** `bash` was missing or the `ENTRYPOINT` path was wrong in the Dockerfiles.
- **Root cause:** Git on Windows checked out `.sh` files with `CRLF` (`\r\n`) line endings, so Linux `bash` inside the containers read `pipefail\r` as an invalid option name.
- **Fix:** Added `.gitattributes` (`*.sh text eol=lf`) and normalized all `.sh` files (`collect.sh`, `monitor.sh`, `predict.sh`, and test scripts) to `LF`. See commit `37ea193`.
- **Verification evidence:** Observed in `docker compose up --build` container logs.

## 7. `wc: 'standard input': Is a directory` on Windows Docker Desktop (`guard-1`)

- **Component:** GUARD DOG (`guard/guarddog/monitor.sh`)
- **Owner:** Omar (Windows Docker integration) & Ziad (GUARD DOG)
- **Error / observation:** `docker compose up --build` showed `guard-1 | wc: 'standard input': Is a directory` on every scan cycle.
- **Initial assumption:** `wc -c` was receiving invalid shell redirection inside `monitor.sh`.
- **Root cause:** On Windows Docker Desktop, `/var/log/auth.log` does not exist on the host, so Docker mounts an empty directory at `/var/log/auth.log`. `[[ -r "$AUTH_LOG_PATH" ]]` returned true for a directory, causing `wc -c < "$auth_file"` to fail.
- **Fix:** Updated `guard/guarddog/monitor.sh` to check `[[ -f "$AUTH_LOG_PATH" && -r "$AUTH_LOG_PATH" ]]` so directories are skipped cleanly.
- **Verification evidence:** Observed in `docker compose up --build` terminal output.

## 8. `NameError: name 're' is not defined` in `web/server.py`

- **Component:** VOICE / Web Server (`web/server.py`)
- **Owner:** Omar
- **Error / observation:** Sending voice commands over `/api/v1/voice` raised `NameError: name 're' is not defined` inside `_match_whole_command` and closed the WebSocket.
- **Root cause:** A rollback/merge of `web/server.py` omitted `import re` at the top of the file.
- **Fix:** Restored `import re` and wrapped WebSocket binary frame handling in error isolation.
- **Verification evidence:** Observed in browser console / server logs and verified voice command routing after fix.

## 9. Guard Dog flagging SysPet's own port `8080` as a security alert

- **Component:** GUARD DOG (`guard/guarddog/monitor.sh`)
- **Owner:** Omar & Ziad
- **Error / observation:** Every run of the stack immediately triggered `Scared` / `Worried` mood because `8080` (SysPet's own web server) appeared as a newly opened listening port.
- **Root cause:** `monitor.sh` treated all listening TCP ports not in the initial baseline equally, including the application's own `PORT=8080`.
- **Fix:** Added port `8080` to the trusted listening-port allowlist so SysPet's own web port does not raise false alerts while other unexpected ports still trigger alerts.
- **Verification evidence:** Verified `DANGER: 0` in live dashboard when only port `8080` is listening.

## 10. Middle contact-shadow smudge & dais clipping on the 3D Pyramid

- **Component:** FACE (`web/face/css/pyramid.css`, `web/face/css/main.css`, `web/face/js/temple-3d.js`)
- **Owner:** Omar
- **Error / observation:** The CSS 3D pyramid appeared to clip through the front of the 3D dais, `Tired` mood overrode the sandstone look with flat muddy brown, and a dark horizontal smudge appeared across the middle of the pyramid's front face.
- **Root cause:** `.center-pyramid-wrap` (`translate(-50%, -78%)`) positioned the pyramid base below `daisAnchor`, mood rules overwrote the sandstone gradients, and `.pyramid-stage::after` painted after `.pyramid` in stacking order, drawing the floor shadow on top of the front face.
- **Fix:** Unified all 7 moods with carved sandstone + golden capstone textures, aligned `.center-pyramid-wrap` flush onto the dais (`calc(-100% + 52px)`), moved the contact shadow to `.pyramid-stage::before` (`z-index: 1`) behind `.pyramid` (`z-index: 2`), and added an invisible Three.js `shadowProxy` for real directional shadows.
- **Verification evidence:** Verified in browser screenshots across `Happy`, `Hungry`, and `Sleeping` moods.

## 11. Cached `report.css` hiding translucent styling inside `#report-frame`

- **Component:** FACE (`web/face/report.html`, `web/face/css/report.css`, `web/face/index.html`)
- **Owner:** Omar
- **Error / observation:** After updating `report.css` to transparent bronze glass, the 1-Hour Report modal still rendered the old opaque dark-blue stylesheet inside the `<iframe>`.
- **Root cause:** The browser cached `css/report.css` (and the iframe lacked `allowtransparency="true"` / `html` transparent background).
- **Fix:** Added `allowtransparency="true"` on `#report-frame`, cache-buster `?v=final1` on `report.css`, and `html, body { background: transparent !important; }`.
- **Verification evidence:** Code-path verified; requires container rebuild (`docker compose up --build`) and hard refresh (`Ctrl+Shift+R`).
