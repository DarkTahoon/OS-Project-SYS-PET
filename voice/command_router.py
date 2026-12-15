"""Local, engine-independent SysPet voice command routing."""

from __future__ import annotations

import os
import re
import math
from datetime import datetime, timezone
from typing import Any


COMMANDS = {
    "status": "status",
    "danger": "security",
    "security": "security",
    "brain": "predictions",
    "cpu": "cpu",
    "c p u": "cpu",
    "processor": "cpu",
    "ram": "memory",
    "r a m": "memory",
    "memory": "memory",
    "temperature": "temperature",
    "disk": "disk",
    "network": "network",
}
VOICE_STATUSES = {"disabled", "listening", "recognizing", "ready"}


def _timestamp() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def status_event(status: str) -> dict[str, str]:
    """Build a schema-compliant voice status event for an engine adapter."""
    if status not in VOICE_STATUSES:
        raise ValueError(f"Unsupported voice status: {status}")
    return {"type": "voice.status", "timestamp": _timestamp(), "status": status}


def error_event(message: str) -> dict[str, str]:
    """Build a schema-compliant voice error event for an engine adapter."""
    if not message.strip():
        raise ValueError("Voice error messages must not be empty")
    return {"type": "voice.error", "timestamp": _timestamp(), "message": message.strip()}


def _number(value: Any) -> str:
    try:
        number = float(value)
        return f"{number:.0f}" if math.isfinite(number) else "unavailable"
    except (OverflowError, TypeError, ValueError):
        return "unavailable"


def _percent(value: Any) -> str:
    try:
        number = float(value)
        return f"{number:.0f}" if math.isfinite(number) and 0 <= number <= 100 else "unavailable"
    except (OverflowError, TypeError, ValueError):
        return "unavailable"


def _response(action: str, snapshot: dict[str, Any]) -> str:
    metrics = snapshot.get("metrics") or {}
    if action == "status":
        mood = snapshot.get("mood") or "unknown"
        return f"Your system is {mood}."
    if action == "security":
        count = snapshot.get("security_alert_count", "unavailable")
        if isinstance(count, bool) or not isinstance(count, (int, float)) or count < 0:
            count = "unavailable"
        elif isinstance(count, float) and not math.isfinite(count):
            count = "unavailable"
        return f"There are {count} security alerts to review."
    if action == "predictions":
        prediction = snapshot.get("prediction_summary")
        return str(prediction) if prediction else "No prediction is available."
    if action == "cpu":
        value = _percent((metrics.get("cpu") or {}).get("usage_percent"))
        return f"CPU usage is {value} percent."
    if action == "memory":
        value = _percent((metrics.get("memory") or {}).get("usage_percent"))
        return f"Memory usage is {value} percent."
    if action == "temperature":
        value = (metrics.get("temperature") or {}).get("celsius")
        return "System temperature is unavailable." if value is None else f"System temperature is {_number(value)} degrees Celsius."
    if action == "disk":
        disks = metrics.get("disk", [])
        if not disks:
            return "Disk usage is unavailable."
        return f"Disk usage is {_percent(disks[0].get('usage_percent'))} percent."
    if action == "network":
        interfaces = metrics.get("network") or []
        if not interfaces:
            return "Network statistics are unavailable."
        try:
            received = sum(int(item["rx_bytes"]) for item in interfaces)
            sent = sum(int(item["tx_bytes"]) for item in interfaces)
        except (KeyError, TypeError, ValueError):
            return "Network statistics are unavailable."
        return f"Network counters show {received} bytes received and {sent} bytes sent."
    return "I did not recognize that command."


def route_transcript(
    transcript: str,
    snapshot: dict[str, Any],
    wake_word: str | None = None,
) -> dict[str, Any] | None:
    """Return a typed UI event after a configured wake word and known command."""
    configured_wake_word = (wake_word or os.environ.get("SYSPET_WAKE_WORD", "")).strip()
    if not configured_wake_word:
        return None

    normalized = re.sub(r"[^a-z0-9 ]+", " ", transcript.lower())
    normalized = " ".join(normalized.split())
    normalized_wake = re.sub(r"[^a-z0-9 ]+", " ", configured_wake_word.lower())
    normalized_wake = " ".join(normalized_wake.split())
    if not normalized_wake:
        return None
    wake = re.escape(normalized_wake)
    match = re.search(rf"(?:^|\s){wake}(?:\s+|$)(.*)$", normalized)
    if not match:
        return None

    command_text = match.group(1).strip()
    command = COMMANDS.get(command_text)
    if command is None:
        return {
            "type": "voice.command_unrecognized",
            "timestamp": _timestamp(),
            "command_text": command_text,
            "response_text": "I did not recognize that command.",
        }

    return {
        "type": "voice.command_recognized",
        "timestamp": _timestamp(),
        "command": command,
        "command_text": command_text,
        "response_text": _response(command, snapshot),
    }


def route_transcript_events(
    transcript: str,
    snapshot: dict[str, Any],
    wake_word: str | None = None,
) -> list[dict[str, Any]]:
    """Return command feedback and a separate response event for the WebSocket."""
    command_event = route_transcript(transcript, snapshot, wake_word)
    if command_event is None:
        return []

    timestamp = command_event["timestamp"]
    return [
        command_event,
        {
            "type": "voice.response",
            "timestamp": timestamp,
            "response_text": command_event["response_text"],
        },
    ]
