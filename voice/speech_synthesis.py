"""Local WAV speech synthesis through the eSpeak NG command-line program."""

from __future__ import annotations

import os
import shutil
import subprocess
import tempfile
from pathlib import Path


def synthesize_wav(text: str, timeout_seconds: float = 5.0) -> bytes:
    """Return a short WAV response; audio generation stays on the local host."""
    speech_text = " ".join(text.split())
    if not speech_text:
        raise ValueError("Speech text must not be empty")
    if len(speech_text) > 240:
        speech_text = speech_text[:237].rsplit(" ", 1)[0] + "..."

    executable = os.environ.get("SYSPET_ESPEAK_EXECUTABLE") or shutil.which("espeak-ng")
    if not executable:
        raise FileNotFoundError("Install eSpeak NG or configure SYSPET_ESPEAK_EXECUTABLE")

    file_descriptor, temporary_name = tempfile.mkstemp(prefix="syspet-voice-", suffix=".wav")
    os.close(file_descriptor)
    temporary_path = Path(temporary_name)
    try:
        result = subprocess.run(
            [executable, "-s", "165", "-w", str(temporary_path), speech_text],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
            check=False,
            timeout=timeout_seconds,
        )
        audio = temporary_path.read_bytes() if result.returncode == 0 else b""
        if not audio.startswith(b"RIFF"):
            raise RuntimeError("eSpeak NG did not produce a valid WAV response")
        return audio
    finally:
        temporary_path.unlink(missing_ok=True)
