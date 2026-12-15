"""SysPet Web service: serves FACE static UI, /api/v1/* JSON/SSE, and /api/v1/voice WebSocket."""

from __future__ import annotations

import asyncio
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from aiohttp import WSMsgType, web

ROOT_DIR = Path(__file__).resolve().parent.parent
FACE_DIR = Path(__file__).resolve().parent / "face"
DATA_DIR = Path(os.environ.get("SYSPET_DATA_DIR", ROOT_DIR / "data"))
THRESHOLDS_FILE = Path(os.environ.get("SYSPET_THRESHOLDS_FILE", ROOT_DIR / "shared" / "config" / "thresholds.json"))
PORT = int(os.environ.get("PORT", "8080"))

try:
    from voice.audio_pipeline import LocalVoicePipeline  # type: ignore
except Exception:
    LocalVoicePipeline = None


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


async def handle_config(_: web.Request) -> web.Response:
    return web.json_response(
        {
            "wakeWordPlaceholder": os.environ.get("SYSPET_WAKE_WORD") or "[UNDECIDED]",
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

    pipeline = LocalVoicePipeline(snapshot_provider=build_voice_snapshot)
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
                    await ws.send_json(ev)
            elif msg.type == WSMsgType.ERROR:
                break
    finally:
        await asyncio.to_thread(pipeline.stop)
        await ws.close()
    return ws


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
    app.router.add_static("/", FACE_DIR, show_index=False)
    return app


if __name__ == "__main__":
    web.run_app(create_app(), host="0.0.0.0", port=PORT)
