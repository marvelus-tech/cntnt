"""Post-export QA gates (Phase 5): ffprobe, loudness, frame variance, captions."""
from __future__ import annotations

import json
import subprocess
from pathlib import Path
from typing import Any


def _run(cmd: list[str]) -> subprocess.CompletedProcess[str]:
    return subprocess.run(cmd, capture_output=True, text=True, check=False)


def ffprobe_json(path: Path) -> dict[str, Any]:
    proc = _run(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "stream=codec_type,codec_name,profile,width,height,pix_fmt,r_frame_rate,sample_rate,channels",
            "-show_format",
            "-of",
            "json",
            str(path),
        ]
    )
    if proc.returncode != 0:
        return {"streams": [], "format": {}}
    return json.loads(proc.stdout or "{}")


def evaluate_video_spec(probe: dict[str, Any]) -> tuple[bool, list[str]]:
    failures: list[str] = []
    streams = probe.get("streams") or []
    video = next((s for s in streams if s.get("codec_type") == "video"), None)
    audio = next((s for s in streams if s.get("codec_type") == "audio"), None)
    if not video:
        failures.append("ffprobe: missing video stream")
    else:
        if video.get("width") != 1080:
            failures.append(f"ffprobe: width {video.get('width')} expected 1080")
        if video.get("height") != 1920:
            failures.append(f"ffprobe: height {video.get('height')} expected 1920")
        if video.get("codec_name") != "h264":
            failures.append(f"ffprobe: codec {video.get('codec_name')} expected h264")
        if video.get("pix_fmt") != "yuv420p":
            failures.append(f"ffprobe: pix_fmt {video.get('pix_fmt')} expected yuv420p")
        rate = str(video.get("r_frame_rate") or "")
        fps = None
        if "/" in rate:
            num, den = rate.split("/", 1)
            try:
                fps = float(num) / float(den)
            except ValueError:
                fps = None
        if fps is None or abs(fps - 30.0) > 0.08:
            failures.append(f"ffprobe: fps {fps} expected 30")
        profile = str(video.get("profile") or "").lower()
        if profile and "high" not in profile:
            failures.append(f"ffprobe: profile {video.get('profile')} expected High")
    if not audio:
        failures.append("ffprobe: missing audio stream")
    else:
        if audio.get("codec_name") != "aac":
            failures.append(f"ffprobe: audio codec {audio.get('codec_name')} expected aac")
        if str(audio.get("sample_rate")) != "48000":
            failures.append(
                f"ffprobe: sample_rate {audio.get('sample_rate')} expected 48000"
            )
    return len(failures) == 0, failures


def measure_loudness_wav(wav_path: Path) -> tuple[dict[str, float], list[str]]:
    failures: list[str] = []
    proc = _run(
        [
            "ffmpeg",
            "-hide_banner",
            "-nostats",
            "-i",
            str(wav_path),
            "-af",
            "ebur128=peak=true",
            "-f",
            "null",
            "-",
        ]
    )
    stderr = proc.stderr or ""
    integrated = None
    peak = None
    for line in stderr.splitlines():
        if "I:" in line and "LUFS" in line:
            try:
                integrated = float(line.split("I:")[1].split("LUFS")[0].strip())
            except ValueError:
                pass
        if "Peak:" in line and "dBFS" in line:
            try:
                peak = float(line.split("Peak:")[1].split("dBFS")[0].strip())
            except ValueError:
                pass
    out: dict[str, float] = {}
    if integrated is not None:
        out["integratedLufs"] = integrated
    else:
        failures.append("loudness: missing integrated LUFS on master WAV")
    if peak is not None:
        out["truePeakDbtp"] = peak
    else:
        failures.append("loudness: missing true peak on master WAV")
    if integrated is not None and abs(integrated - (-14.0)) > 1.5:
        failures.append(f"loudness: integrated {integrated:.1f} LUFS expected ~-14")
    if peak is not None and peak > -1.0:
        failures.append(f"loudness: true peak {peak:.1f} dBTP exceeds -1")
    return out, failures


def frame_variance(mp4_path: Path, t_sec: float = 1.0) -> tuple[float, list[str]]:
    failures: list[str] = []
    proc = subprocess.run(
        [
            "ffmpeg",
            "-hide_banner",
            "-ss",
            str(t_sec),
            "-i",
            str(mp4_path),
            "-frames:v",
            "1",
            "-f",
            "rawvideo",
            "-pix_fmt",
            "rgb24",
            "-",
        ],
        capture_output=True,
        check=False,
    )
    if proc.returncode != 0 or not proc.stdout:
        failures.append("frame: could not extract sample frame")
        return 0.0, failures
    rgb = proc.stdout
    if len(rgb) < 3:
        failures.append("frame: frame too small")
        return 0.0, failures
    total = len(rgb)
    mean = sum(rgb) / total
    var = sum((b - mean) ** 2 for b in rgb) / total
    if var < 8.0:
        failures.append(f"frame: variance {var:.2f} below 8 (solid slate?)")
    return var, failures


def caption_tokens_from_recipe(recipe: dict[str, Any]) -> list[str]:
    house = recipe.get("houseProject") or {}
    captions = house.get("captions") or []
    tokens: list[str] = []
    for block in captions:
        for line in block.get("lines") or []:
            for tok in line:
                text = str(tok.get("text") or "").lower()
                text = "".join(c for c in text if c.isalnum())
                if text:
                    tokens.append(text)
    return tokens


def evaluate_caption_stub(recipe: dict[str, Any], vocabulary_hint: str = "") -> list[str]:
    failures: list[str] = []
    tokens = caption_tokens_from_recipe(recipe)
    if not tokens:
        failures.append("captions: no kinetic tokens in recipe")
        return failures
    hint = vocabulary_hint.strip().lower().split()
    hint_norm = ["".join(c for c in w if c.isalnum()) for w in hint if w]
    if len(hint_norm) >= 3:
        cap_set = set(tokens)
        if all(h in cap_set for h in hint_norm) and all(t in hint_norm for t in tokens):
            failures.append("captions: vocabularyHint-only stub text")
    return failures


def run_export_qa(
    mp4_path: Path,
    recipe: dict[str, Any],
    master_wav: Path | None = None,
    vocabulary_hint: str = "",
) -> dict[str, Any]:
    failures: list[str] = []
    checks: dict[str, bool] = {}

    probe = ffprobe_json(mp4_path)
    ok_v, fail_v = evaluate_video_spec(probe)
    checks["videoSpec"] = ok_v
    failures.extend(fail_v)

    var, fail_f = frame_variance(mp4_path)
    checks["frameSanity"] = len(fail_f) == 0
    failures.extend(fail_f)

    if master_wav and master_wav.is_file():
        _loud, fail_l = measure_loudness_wav(master_wav)
        checks["loudness"] = len(fail_l) == 0
        failures.extend(fail_l)
    else:
        checks["loudness"] = False
        failures.append("loudness: master WAV not available for export QA")

    fail_c = evaluate_caption_stub(recipe, vocabulary_hint)
    checks["captions"] = len(fail_c) == 0
    failures.extend(fail_c)

    proc = _run(["ffmpeg", "-version"])
    ffmpeg_ver = (proc.stdout or proc.stderr or "").split("\n", 1)[0]

    return {
        "pass": len(failures) == 0,
        "failures": failures,
        "checks": checks,
        "frameVariance": var,
        "ffmpegVersion": ffmpeg_ver,
    }