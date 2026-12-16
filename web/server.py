"""SysPet Web service: serves FACE static UI, /api/v1/* JSON/SSE, and /api/v1/voice WebSocket."""

from __future__ import annotations

import asyncio
import base64
import json
import os
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from aiohttp import WSMsgType, web

ROOT_DIR = Path(__file__).resolve().parent.parent
FACE_DIR = Path(__file__).resolve().parent / "face"
DATA_DIR = Path(os.environ.get("SYSPET_DATA_DIR", ROOT_DIR / "data"))
THRESHOLDS_FILE = Path(os.environ.get("SYSPET_THRESHOLDS_FILE", ROOT_DIR / "shared" / "config" / "thresholds.json"))
PORT = int(os.environ.get("PORT", "8080"))
VOICE_FOCUS_STATE: dict[str, Any] = {"seq": 0, "panel": "status"}
HUMAN_MALE_VOICE = os.environ.get("SYSPET_TTS_VOICE", "en-US-AndrewNeural")


async def synthesize_human_audio(text: str) -> tuple[str, str] | None:
    """Synthesize natural male neural speech via edge-tts, returning (mime, base64)."""
    if not text or edge_tts is None:
        return None
    try:
        comm = edge_tts.Communicate(text, HUMAN_MALE_VOICE)
        chunks = bytearray()
        async for part in comm.stream():
            if part.get("type") == "audio":
                chunks.extend(part["data"])
        if chunks:
            return ("audio/mpeg", base64.b64encode(bytes(chunks)).decode("ascii"))
    except Exception:
        return None
    return None

try:
    import edge_tts  # type: ignore
except Exception:
    edge_tts = None

try:
    from voice.audio_pipeline import COMMANDS, LocalVoicePipeline  # type: ignore
    from voice.command_router import error_event, route_transcript_events, status_event  # type: ignore
    from voice.speech_synthesis import synthesize_wav  # type: ignore
except Exception:
    COMMANDS = []
    LocalVoicePipeline = None
    error_event = None
    route_transcript_events = None
    status_event = None
    synthesize_wav = None


def utc_now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def read_jsonl(filename: str, limit: int = 50) -> list[dict[str, Any]]:
    path = DATA_DIR / filename
    if not path.is_file():
        return []
    records: list[dict[str, Any]] = []
    with path.open("r", encoding="utf-8", errors="replace") as handle:
        for line in handle:
            line = line.strip()
            if not line:
                continue
            try:
                records.append(json.loads(line))
            except json.JSONDecodeError:
                continue
    return records[-limit:] if limit > 0 else records


def load_thresholds() -> dict[str, Any]:
    defaults = {
        "cpuTiredPercent": 70,
        "loadOneTired": 2.0,
        "diskHungryPercent": 85,
        "tempFeverCelsius": 80,
        "vmMemoryFeverPercent": 85,
        "sleepIdleSeconds": 300,
        "sleepMaxCpuPercent": 5,
    }
    if THRESHOLDS_FILE.is_file():
        try:
            raw = json.loads(THRESHOLDS_FILE.read_text(encoding="utf-8"))
            defaults["cpuTiredPercent"] = raw.get("cpu_tired_percent", defaults["cpuTiredPercent"])
            defaults["vmMemoryFeverPercent"] = raw.get("memory_warning_percent", defaults["vmMemoryFeverPercent"])
            defaults["tempFeverCelsius"] = raw.get("temperature_fever_celsius", defaults["tempFeverCelsius"])
            if "disk_free_warning_percent" in raw:
                defaults["diskHungryPercent"] = 100 - int(raw["disk_free_warning_percent"])
        except Exception:
            pass
    return defaults


def build_voice_snapshot() -> dict[str, Any]:
    metrics_list = read_jsonl("metrics.jsonl", 1)
    sec_list = read_jsonl("security-events.jsonl", 20)
    pred_list = read_jsonl("predictions.jsonl", 1)
    active_sec = [e for e in sec_list if e.get("severity") not in ("info", "resolved")]
    latest_pred = pred_list[-1] if pred_list else {}
    return {
        "mood": "unknown",
        "metrics": metrics_list[-1].get("metrics", {}) if metrics_list else {},
        "security_alert_count": len(active_sec),
        "prediction_summary": latest_pred.get("reason", ""),
    }


class VoskDirectSession:
    """Fallback/PTT voice session using Vosk + Ziad's command_router & espeak-ng
    when no openWakeWord .tflite file is configured (supports 'Ram-Sys <cmd>' or PTT)."""

    WAKE_ALIASES = ("ram-sys", "ram sys", "ramses", "ramsis", "ram says", "ram system")

    def __init__(self, ptt_mode: bool = False) -> None:
        self.ptt_mode = ptt_mode
        self.vosk_path = Path(os.environ.get("SYSPET_VOSK_MODEL_PATH", ""))
        self.command_timeout = float(os.environ.get("SYSPET_COMMAND_TIMEOUT_SECONDS", "8"))
        self.command_deadline = 0.0
        self.model = None
        self.recognizer = None

    def start(self) -> list[dict[str, Any]]:
        if not self.vosk_path.is_dir():
            return [error_event(f"Vosk model directory not found: {self.vosk_path}")]
        try:
            from vosk import KaldiRecognizer, Model  # type: ignore

            grammar = json.dumps(list(COMMANDS) + list(self.WAKE_ALIASES) + ["[unk]"])
            self.model = Model(str(self.vosk_path))
            self.recognizer = KaldiRecognizer(self.model, 16000, grammar)
            self.command_deadline = 0.0
            return [status_event("listening")]
        except Exception as exc:
            return [error_event(f"Could not start Vosk recognizer: {exc}")]

    def feed_audio(self, pcm_s16le: bytes) -> list[dict[str, Any]]:
        if self.recognizer is None:
            return []

        now = time.monotonic()
        if self.recognizer.AcceptWaveform(pcm_s16le):
            result = json.loads(self.recognizer.Result() or "{}")
            text = (result.get("text") or "").strip().lower()
            if not text or text == "[unk]":
                if self.command_deadline and now > self.command_deadline:
                    self.command_deadline = 0.0
                    return [status_event("listening")]
                return []
            return self._route_text(text)

        # While armed after wake word, check PartialResult for instant command response
        if self.ptt_mode or (self.command_deadline > 0.0 and now <= self.command_deadline):
            partial = json.loads(self.recognizer.PartialResult() or "{}")
            ptext = (partial.get("partial") or "").replace("[unk]", "").strip().lower()
            if ptext:
                for cmd in sorted(COMMANDS, key=len, reverse=True):
                    if cmd in ptext.split() or ptext.endswith(cmd):
                        self.recognizer.Reset()
                        return self._route_text(cmd)

        if self.command_deadline and now > self.command_deadline:
            self.command_deadline = 0.0
            return [status_event("listening")]
        return []

    def _route_text(self, text: str) -> list[dict[str, Any]]:
        events: list[dict[str, Any]] = []
        cleaned = text.replace("[unk]", "").strip()
        wake_found = False
        for alias in self.WAKE_ALIASES:
            if alias in cleaned:
                wake_found = True
                cleaned = cleaned.replace(alias, "").strip()

        now = time.monotonic()
        armed = self.ptt_mode or (self.command_deadline > 0.0 and now <= self.command_deadline)

        if not wake_found and not armed:
            return []

        if wake_found:
            events.append({
                "type": "voice.wake_detected",
                "timestamp": utc_now(),
                "wake_word": os.environ.get("SYSPET_WAKE_WORD", "Ram-Sys"),
            })
            if not cleaned:
                # User said the wake word and paused: arm an 8s window for the command
                self.command_deadline = now + self.command_timeout
                events.append(status_event("recognizing"))
                return events

        if not cleaned:
            return events

        # Extract known command if extra filler words exist
        matched_cmd = cleaned
        for cmd in sorted(COMMANDS, key=len, reverse=True):
            if cmd in cleaned:
                matched_cmd = cmd
                break

        self.command_deadline = 0.0
        wake_prefix = os.environ.get("SYSPET_WAKE_WORD", "Ram-Sys")
        print(f"[voice] routing command: '{matched_cmd}' (raw: '{text}')", flush=True)
        routed = route_transcript_events(
            f"{wake_prefix} {matched_cmd}",
            build_voice_snapshot(),
            wake_word=wake_prefix,
        )
        for ev in routed:
            if ev.get("type") == "voice.response" and synthesize_wav is not None:
                try:
                    wav_bytes = synthesize_wav(ev["response_text"])
                    ev["audio_format"] = "audio/wav"
                    ev["audio_base64"] = base64.b64encode(wav_bytes).decode("ascii")
                except Exception:
                    pass
            events.append(ev)
        if not self.ptt_mode:
            events.append(status_event("listening"))
        return events

    def stop(self) -> list[dict[str, Any]]:
        self.recognizer = None
        self.model = None
        return [status_event("disabled")]


async def handle_config(_: web.Request) -> web.Response:
    return web.json_response(
        {
            "wakeWordPlaceholder": os.environ.get("SYSPET_WAKE_WORD") or "Ram-Sys",
            "pollIntervalMs": int(os.environ.get("SYSPET_INTERVAL_SECONDS", "5")) * 1000,
            "thresholds": load_thresholds(),
        }
    )


async def handle_metrics(request: web.Request) -> web.Response:
    if request.query.get("window") == "1h":
        cutoff = datetime.now(timezone.utc).timestamp() - 3600
        records = read_jsonl("metrics.jsonl", 720)
        filtered = []
        for rec in records:
            try:
                ts = datetime.fromisoformat(rec["timestamp"].replace("Z", "+00:00")).timestamp()
                if ts >= cutoff:
                    filtered.append(rec)
            except Exception:
                continue
        return web.json_response(filtered)
    limit = int(request.query.get("limit", "30"))
    return web.json_response(read_jsonl("metrics.jsonl", limit))


async def handle_alerts(request: web.Request) -> web.Response:
    return web.json_response(read_jsonl("alerts.jsonl", int(request.query.get("limit", "20"))))


async def handle_predictions(request: web.Request) -> web.Response:
    return web.json_response(read_jsonl("predictions.jsonl", int(request.query.get("limit", "5"))))


async def handle_security(request: web.Request) -> web.Response:
    return web.json_response(read_jsonl("security-events.jsonl", int(request.query.get("limit", "10"))))


async def handle_events(request: web.Request) -> web.StreamResponse:
    response = web.StreamResponse(
        status=200,
        headers={
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
        },
    )
    await response.prepare(request)
    await response.write(b": connected\n\n")

    offsets: dict[str, int] = {}
    files = ("metrics.jsonl", "alerts.jsonl", "predictions.jsonl", "security-events.jsonl")
    for fname in files:
        fpath = DATA_DIR / fname
        offsets[fname] = fpath.stat().st_size if fpath.is_file() else 0

    try:
        while True:
            for fname in files:
                fpath = DATA_DIR / fname
                if not fpath.is_file():
                    continue
                size = fpath.stat().st_size
                if size < offsets[fname]:
                    offsets[fname] = 0
                if size > offsets[fname]:
                    with fpath.open("r", encoding="utf-8", errors="replace") as handle:
                        handle.seek(offsets[fname])
                        chunk = handle.read()
                        offsets[fname] = handle.tell()
                    for line in chunk.splitlines():
                        line = line.strip()
                        if line:
                            await response.write(f"data: {line}\n\n".encode("utf-8"))
            await asyncio.sleep(2)
    except (asyncio.CancelledError, ConnectionResetError):
        pass
    return response


async def handle_voice_ws(request: web.Request) -> web.WebSocketResponse:
    ws = web.WebSocketResponse()
    await ws.prepare(request)

    if LocalVoicePipeline is None:
        await ws.send_json(
            {
                "type": "voice.error",
                "timestamp": utc_now(),
                "message": "Voice engine module is not installed in this container.",
            }
        )
        await ws.close()
        return ws

    wake_model = Path(os.environ.get("SYSPET_WAKE_MODEL_PATH", ""))
    ptt_mode = request.query.get("mode") == "ptt"
    if wake_model.is_file() and not ptt_mode:
        pipeline: Any = LocalVoicePipeline(snapshot_provider=build_voice_snapshot)
    else:
        pipeline = VoskDirectSession(ptt_mode=ptt_mode)

    try:
        for ev in await asyncio.to_thread(pipeline.start):
            await ws.send_json(ev)

        async for msg in ws:
            if msg.type == WSMsgType.TEXT:
                try:
                    payload = json.loads(msg.data)
                    if payload.get("type") == "audio.config":
                        continue
                except json.JSONDecodeError:
                    continue
            elif msg.type == WSMsgType.BINARY:
                events = await asyncio.to_thread(pipeline.feed_audio, msg.data)
                for ev in events:
                    if ev.get("type") == "voice.command_recognized":
                        VOICE_FOCUS_STATE["seq"] = int(VOICE_FOCUS_STATE["seq"]) + 1
                        VOICE_FOCUS_STATE["panel"] = ev.get("command", "status")
                    elif ev.get("type") == "voice.response" and ev.get("response_text"):
                        neural = await synthesize_human_audio(ev["response_text"])
                        if neural is not None:
                            ev["audio_format"], ev["audio_base64"] = neural
                    await ws.send_json(ev)
            elif msg.type == WSMsgType.ERROR:
                break
    finally:
        await asyncio.to_thread(pipeline.stop)
        await ws.close()
    return ws


async def handle_voice_focus(_: web.Request) -> web.Response:
    return web.json_response(VOICE_FOCUS_STATE)


async def handle_index(_: web.Request) -> web.FileResponse:
    return web.FileResponse(FACE_DIR / "index.html")


def create_app() -> web.Application:
    app = web.Application()
    app.router.add_get("/", handle_index)
    app.router.add_get("/api/v1/config", handle_config)
    app.router.add_get("/api/v1/metrics", handle_metrics)
    app.router.add_get("/api/v1/alerts", handle_alerts)
    app.router.add_get("/api/v1/predictions", handle_predictions)
    app.router.add_get("/api/v1/security-events", handle_security)
    app.router.add_get("/api/v1/events", handle_events)
    app.router.add_get("/api/v1/voice", handle_voice_ws)
    app.router.add_get("/api/v1/voice-focus", handle_voice_focus)
    app.router.add_static("/", FACE_DIR, show_index=False)
    return app


if __name__ == "__main__":
    web.run_app(create_app(), host="0.0.0.0", port=PORT)
