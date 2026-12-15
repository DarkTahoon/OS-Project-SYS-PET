# SysPet Design Decisions

## Data records

Runtime history uses UTF-8 JSON Lines with UTC RFC 3339 timestamps and schema version `"1.0"`. Metric field names, units, and shared event fields are defined in `INTEGRATION.md`.

## Thresholds

Thresholds remain configurable. Final values and rationale will be recorded after collecting measurements from team machines and reviewing the stress diary. No team measurement baseline has been committed yet.

## Creature and moods

The required mood set is Happy, Tired, Hungry, Feverish, Scared, Worried, and Sleeping. FACE owns the visual design and mood faces. Triggers follow the assignment and consume measured thresholds, Guard Dog events, Brain predictions, and sustained inactivity. When `temperature.celsius` is `null`, **Feverish** uses `memory.usage_percent >= 85` as its VM fallback. Memory usage remains available when virtualized hosts do not expose thermal sensors; the 85% cutoff is provisional pending stress-diary calibration.

## Voice

The pet is named **Ram-Sys**. Its wake word is written/configured as **“Ram-Sys”** and pronounced **“Ramses.”** Set `SYSPET_WAKE_WORD=Ram-Sys`. The local pipeline uses openWakeWord to detect the configured phrase and Vosk for command speech only after wake detection. It processes 16 kHz mono PCM in 80 ms frames, loads models only while the user has enabled voice, and releases them when voice is disabled. eSpeak NG creates a local WAV response which is sent to the UI for playback. The UI receives typed events through the WebSocket contract in `INTEGRATION.md`.

Python package versions are pinned in `voice/requirements.txt`. The runtime does not download speech models. Model files remain outside Git; a selected wake model must correspond to the configured phrase and have a license suitable for project use. The openWakeWord code is Apache 2.0, while its included pretrained models are CC BY-NC-SA 4.0, so do not redistribute those models without following that license. Vosk provides offline streaming recognition. See the [openWakeWord project](https://github.com/dscripka/openWakeWord), [Vosk documentation](https://alphacephei.com/vosk/), and [eSpeak NG project](https://github.com/espeak-ng/espeak-ng).
