"""Local wake-word and post-wake command audio pipeline."""

from __future__ import annotations

import json
import math
import os
import subprocess
import time
import base64
from pathlib import Path
from typing import Any, Callable

from .command_router import route_transcript_events, status_event, error_event
from .speech_synthesis import synthesize_wav


SAMPLE_RATE_HZ = 16_000
FRAME_DURATION_MS = 80
FRAME_SAMPLES = SAMPLE_RATE_HZ * FRAME_DURATION_MS // 1000
FRAME_BYTES = FRAME_SAMPLES * 2  # mono signed 16-bit PCM
COMMANDS = [
    "status",
    "danger",
    "security",
    "brain",
    "cpu",
    "c p u",
    "processor",
    "ram",
    "r a m",
    "memory",
    "temperature",
    "disk",
    "network",
]


class LocalVoicePipeline:
    """Process browser-supplied PCM locally and emit WebSocket-ready JSON events."""

    def __init__(
        self,
        snapshot_provider: Callable[[], dict[str, Any]],
        wake_word: str | None = None,
        wake_model_path: str | None = None,
        vosk_model_path: str | None = None,
        wake_threshold: float | None = None,
        command_timeout_seconds: float | None = None,
    ) -> None:
        self.snapshot_provider = snapshot_provider
        self.wake_word = (wake_word or os.environ.get("SYSPET_WAKE_WORD", "")).strip()
        self.wake_model_path = Path(wake_model_path or os.environ.get("SYSPET_WAKE_MODEL_PATH", ""))
        self.vosk_model_path = Path(vosk_model_path or os.environ.get("SYSPET_VOSK_MODEL_PATH", ""))
        self.wake_threshold = float(
            wake_threshold if wake_threshold is not None else os.environ.get("SYSPET_WAKE_THRESHOLD", "0.5")
        )
        self.command_timeout_seconds = float(
            command_timeout_seconds
            if command_timeout_seconds is not None
            else os.environ.get("SYSPET_COMMAND_TIMEOUT_SECONDS", "8")
        )
        if not math.isfinite(self.wake_threshold) or not 0.0 < self.wake_threshold <= 1.0:
            raise ValueError("Wake threshold must be greater than 0 and at most 1")
        if not math.isfinite(self.command_timeout_seconds) or self.command_timeout_seconds <= 0:
            raise ValueError("Command timeout must be positive")

        self.wake_model: Any = None
        self.vosk_model: Any = None
        self.recognizer: Any = None
        self.state = "disabled"
        self.buffer = bytearray()
        self.deadline = 0.0

    def start(self) -> list[dict[str, str]]:
        """Load local models only after the user enables the microphone."""
        if self.state != "disabled":
            return [status_event(self.state)]
        if not self.wake_word:
            return [error_event("Set SYSPET_WAKE_WORD before enabling voice.")]
        if not self.wake_model_path.is_file():
            return [error_event("The configured local wake-word model file is unavailable.")]
        if not self.vosk_model_path.is_dir():
            return [error_event("The configured local Vosk model directory is unavailable.")]

        try:
            import numpy as np
            from openwakeword.model import Model as WakeModel
            from vosk import KaldiRecognizer, Model as VoskModel
        except ImportError as exc:
            return [error_event(f"A local voice dependency is unavailable: {exc.name}")]

        try:
            self._np = np
            self.wake_model = WakeModel(wakeword_models=[str(self.wake_model_path)])
            self.vosk_model = VoskModel(str(self.vosk_model_path))
            self.recognizer = self._new_recognizer(KaldiRecognizer)
        except Exception as exc:
            self.wake_model = None
            self.vosk_model = None
            self.recognizer = None
            return [error_event(f"Could not load local voice models: {exc}")]

        self.state = "listening"
        self.buffer.clear()
        return [status_event("listening")]

    def stop(self) -> list[dict[str, str]]:
        """Release model memory and stop accepting microphone frames."""
        self.state = "disabled"
        self.buffer.clear()
        self.deadline = 0.0
        self.recognizer = None
        self.wake_model = None
        self.vosk_model = None
        self._np = None
        return [status_event("disabled")]

    def feed_audio(self, pcm_s16le: bytes) -> list[dict[str, Any]]:
        """Process mono 16 kHz PCM; callers may send arbitrary chunk sizes."""
        if self.state == "disabled" or self.wake_model is None:
            return [error_event("Voice is disabled; enable the microphone before sending audio.")]
        if not isinstance(pcm_s16le, bytes):
            return [error_event("Audio input must be a binary PCM frame.")]
        if len(pcm_s16le) > SAMPLE_RATE_HZ * 2 * 2:
            return [error_event("Audio chunk exceeds the two-second input limit.")]

        self.buffer.extend(pcm_s16le)
        events: list[dict[str, Any]] = []
        try:
            while len(self.buffer) >= FRAME_BYTES:
                frame = bytes(self.buffer[:FRAME_BYTES])
                del self.buffer[:FRAME_BYTES]
                if self.state == "listening":
                    events.extend(self._check_wake_word(frame))
                elif self.state == "recognizing":
                    events.extend(self._recognize_command(frame))
            return events
        except Exception as exc:
            self.stop()
            return [
                error_event(f"Local voice processing stopped: {type(exc).__name__}."),
                status_event("disabled"),
            ]

    def _new_recognizer(self, recognizer_type: Any) -> Any:
        grammar = json.dumps(COMMANDS + ["[unk]"])
        recognizer = recognizer_type(self.vosk_model, SAMPLE_RATE_HZ, grammar)
        recognizer.SetWords(False)
        return recognizer

    def _check_wake_word(self, frame: bytes) -> list[dict[str, Any]]:
        audio = self._np.frombuffer(frame, dtype=self._np.dtype("<i2"))
        scores = self.wake_model.predict(audio)
        if not scores or max(float(score) for score in scores.values()) < self.wake_threshold:
            return []

        from vosk import KaldiRecognizer

        self.recognizer = self._new_recognizer(KaldiRecognizer)
        self.state = "recognizing"
        self.deadline = time.monotonic() + self.command_timeout_seconds
        return [
            {
                "type": "voice.wake_detected",
                "timestamp": status_event("recognizing")["timestamp"],
                "wake_word": self.wake_word,
            },
            status_event("recognizing"),
        ]

    def _recognize_command(self, frame: bytes) -> list[dict[str, Any]]:
        if time.monotonic() >= self.deadline:
            result = json.loads(self.recognizer.FinalResult())
            text = result.get("text", "").strip()
            events = self._route(text)
            if not text:
                events = [error_event("No command was heard after the wake word.")]
            self.state = "listening"
            return events + [status_event("listening")]

        if not self.recognizer.AcceptWaveform(frame):
            return []
        result = json.loads(self.recognizer.Result())
        text = result.get("text", "").strip()
        events = self._route(text)
        self.state = "listening"
        return events + [status_event("listening")]

    def _route(self, recognized_text: str) -> list[dict[str, Any]]:
        if not recognized_text:
            return [error_event("Speech was not recognized as a command.")]
        try:
            snapshot = self.snapshot_provider()
            events = route_transcript_events(f"{self.wake_word} {recognized_text}", snapshot, self.wake_word)
            response = next((event for event in events if event["type"] == "voice.response"), None)
            if response is not None:
                try:
                    response["audio_format"] = "audio/wav"
                    response["audio_base64"] = base64.b64encode(synthesize_wav(response["response_text"])).decode("ascii")
                except (FileNotFoundError, RuntimeError, subprocess.TimeoutExpired) as exc:
                    events.append(error_event(f"Could not synthesize the spoken response: {exc}"))
            return events
        except Exception as exc:
            return [error_event(f"Could not prepare the voice response: {exc}")]
