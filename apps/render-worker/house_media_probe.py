"""ffprobe wrapper for house ingest (reference §5)."""
from __future__ import annotations

import json
import subprocess
from pathlib import Path
from typing import Any

from ffprobe_entries import FFPROBE_FORMAT_SHOW_ENTRIES, FFPROBE_STREAM_SHOW_ENTRIES


def run_ffprobe_json(input_path: Path) -> dict[str, Any]:
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-show_entries",
        FFPROBE_STREAM_SHOW_ENTRIES,
        "-show_entries",
        FFPROBE_FORMAT_SHOW_ENTRIES,
        "-show_streams",
        "-show_format",
        "-of",
        "json",
        str(input_path),
    ]
    out = subprocess.check_output(cmd, text=True)
    return json.loads(out)


def _normalize_rotation(deg: float) -> int:
    n = int(deg) % 360
    if n == 270:
        return -90
    return int(deg)


def _rotation_from_stream(stream: dict[str, Any]) -> int | None:
    tags = stream.get("tags") or {}
    if tags.get("rotate") is not None:
        try:
            return _normalize_rotation(float(tags["rotate"]))
        except (TypeError, ValueError):
            pass
    for row in stream.get("side_data_list") or []:
        if isinstance(row, dict) and row.get("rotation") is not None:
            try:
                return _normalize_rotation(float(row["rotation"]))
            except (TypeError, ValueError):
                continue
    if stream.get("rotation") is not None:
        try:
            return _normalize_rotation(float(stream["rotation"]))
        except (TypeError, ValueError):
            pass
    return None


def _parse_fps(rate: str | None) -> float | None:
    if not rate:
        return None
    if "/" in rate:
        num, den = rate.split("/", 1)
        try:
            return float(num) / float(den)
        except (TypeError, ValueError, ZeroDivisionError):
            return None
    try:
        return float(rate)
    except (TypeError, ValueError):
        return None


def summarize_probe(logical_path: str, raw: dict[str, Any]) -> dict[str, Any]:
    streams = raw.get("streams") or []
    fmt = raw.get("format") or {}
    video = next((s for s in streams if s.get("codec_type") == "video"), None)
    audio_streams = [s for s in streams if s.get("codec_type") == "audio"]
    audio = audio_streams[0] if audio_streams else None
    rotation = _rotation_from_stream(video) if video else None
    slim = {
        "format": {
            "duration": fmt.get("duration"),
            "format_name": fmt.get("format_name"),
            "size": fmt.get("size"),
            "bit_rate": fmt.get("bit_rate"),
        },
        "streams": [
            {
                "index": s.get("index"),
                "codec_type": s.get("codec_type"),
                "codec_name": s.get("codec_name"),
                "width": s.get("width"),
                "height": s.get("height"),
                "r_frame_rate": s.get("r_frame_rate"),
                "avg_frame_rate": s.get("avg_frame_rate"),
                "sample_rate": s.get("sample_rate"),
                "channels": s.get("channels"),
                "rotation": s.get("rotation"),
                "tags": s.get("tags"),
                "side_data_list": s.get("side_data_list"),
            }
            for s in streams
        ],
    }
    codec = "unknown"
    if video and video.get("codec_name"):
        codec = str(video["codec_name"])
    elif audio and audio.get("codec_name"):
        codec = str(audio["codec_name"])
    payload: dict[str, Any] = {
        "path": logical_path,
        "codec": codec,
        "width": video.get("width") if video else None,
        "height": video.get("height") if video else None,
        "rotation": rotation,
        "fps": _parse_fps(
            (video or {}).get("r_frame_rate") or (video or {}).get("avg_frame_rate")
        ),
        "durationSec": float(fmt["duration"]) if fmt.get("duration") else None,
        "audioSampleRate": int(audio["sample_rate"])
        if audio and audio.get("sample_rate")
        else None,
        "audioChannels": audio.get("channels") if audio else None,
        "audioStreamCount": len(audio_streams),
        "probeSource": "ffprobe",
        "ffprobe": slim,
    }
    return {k: v for k, v in payload.items() if v is not None}


def probe_file(logical_path: str, input_path: Path) -> dict[str, Any]:
    return summarize_probe(logical_path, run_ffprobe_json(input_path))