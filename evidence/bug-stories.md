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
