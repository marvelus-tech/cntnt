"""
cntnt Modal render worker (Phase B).
Deploy: cd apps/render-worker && modal deploy modal_app.py

Image pins FFmpeg + Node 22 for Remotion headless render.
Set RENDER_REMBG=1 to enable rembg keyframe masks (Python).
"""
from __future__ import annotations

import json
import os
import subprocess
from pathlib import Path

import modal

app = modal.App("cntnt-render")

image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg")
    .pip_install("rembg", "pillow", "numpy", "fastapi")
    .run_commands(
        "curl -fsSL https://deb.nodesource.com/setup_22.x | bash -",
        "apt-get install -y nodejs",
    )
)


@app.function(image=image, timeout=60 * 30, cpu=4, memory=8192)
def render_recipe(job_id: str, recipe: dict) -> dict:
    work = Path("/tmp") / job_id
    work.mkdir(parents=True, exist_ok=True)
    recipe_path = work / "recipe.json"
    recipe_path.write_text(json.dumps(recipe), encoding="utf-8")

    plan = {
        "jobId": job_id,
        "durationSec": recipe.get("durationSec", 12),
        "fps": recipe.get("fps", 30),
        "renderPreset": recipe.get("renderPreset", "default"),
        "renderSections": recipe.get("renderSections"),
        "videoGradeFilter": _house_video_filter(recipe),
        "maskKeyframes": (
            recipe.get("maskTrack", {}) or {}
        ).get("keyframes", []),
    }

    if os.environ.get("RENDER_REMBG") in ("1", "true"):
        _run_rembg_keyframes(plan, work)
    else:
        (work / "masks").mkdir(exist_ok=True)
        (work / "masks" / "README.txt").write_text(
            "rembg skipped; set RENDER_REMBG=1", encoding="utf-8"
        )

    out_mp4 = work / "output.mp4"
    _stub_mux(recipe, out_mp4)

    return {
        "jobId": job_id,
        "outputPath": str(out_mp4),
        "status": "succeeded",
        "plan": plan,
    }


def _run_rembg_keyframes(plan: dict, work: Path) -> None:
    """Extract placeholder keyframe mask files (integrate ffmpeg frame extract in production)."""
    from rembg import remove
    from PIL import Image
    import io

    masks = work / "masks"
    masks.mkdir(exist_ok=True)
    # 1x1 transparent PNG as stand-in when source frame not mounted in stub deploy
    placeholder = Image.new("RGBA", (1080, 1920), (0, 0, 0, 0))
    buf = io.BytesIO()
    placeholder.save(buf, format="PNG")
    raw = buf.getvalue()
    for i, _kf in enumerate(plan.get("maskKeyframes", []) or [{"timeSec": 0}]):
        cut = remove(raw)
        (masks / f"mask_{i}.png").write_bytes(cut)


def _house_video_filter(recipe: dict) -> str:
    """soshl-house B-roll grade (reference docs/reel-house-reference.md §5)."""
    preset = recipe.get("renderPreset", "default")
    if preset != "soshl-house":
        return "format=yuv420p"
    house = recipe.get("houseProject") or {}
    hook = house.get("hook") or {}
    grade = hook.get("grade") or {
        "contrast": 1.08,
        "saturation": 1.1,
        "gamma": 0.97,
    }
    if recipe.get("renderSections") == ["hook"] and hook.get("grade"):
        grade = hook["grade"]
    parts = [
        f"eq=contrast={grade.get('contrast', 1.08)}",
        f"saturation={grade.get('saturation', 1.1)}",
        f"gamma={grade.get('gamma', 0.97)}",
    ]
    if grade.get("brightness") is not None:
        parts.append(f"brightness={grade['brightness']}")
    return ",".join(parts) + ",format=yuv420p"


def _stub_mux(recipe: dict, out_mp4: Path) -> None:
    """Minimal H.264 slate until render-core Remotion bundle is wired in CI."""
    duration = recipe.get("durationSec", 12)
    vf = _house_video_filter(recipe)
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-f",
            "lavfi",
            "-i",
            f"color=c=0x10110E:s=1080x1920:d={duration}",
            "-vf",
            vf,
            "-f",
            "lavfi",
            "-i",
            f"anullsrc=r=48000:cl=mono:d={duration}",
            "-shortest",
            "-c:v",
            "libx264",
            "-preset",
            "medium",
            "-crf",
            "18",
            "-c:a",
            "aac",
            "-b:a",
            "256k",
            "-ac",
            "2",
            str(out_mp4),
        ],
        check=True,
    )


@app.function(image=image, timeout=60 * 10, cpu=2, memory=4096)
def extract_audio_48k(job_id: str, input_b64: str, filename: str) -> dict:
    """48 kHz mono WAV extract for house reel ingest (reference §5)."""
    import base64

    work = Path("/tmp") / f"extract_{job_id}"
    work.mkdir(parents=True, exist_ok=True)
    safe = "".join(c for c in filename if c.isalnum() or c in "._-") or "input.bin"
    input_path = work / safe
    output_path = work / "out_48k.wav"
    input_path.write_bytes(base64.b64decode(input_b64))
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(input_path),
            "-ac",
            "1",
            "-ar",
            "48000",
            "-sample_fmt",
            "flt",
            str(output_path),
        ],
        check=True,
    )
    wav_b64 = base64.b64encode(output_path.read_bytes()).decode("ascii")
    return {"jobId": job_id, "status": "ready", "wavB64": wav_b64}


@app.function(image=image)
@modal.fastapi_endpoint(method="POST")
def render_web(payload: dict) -> dict:
    job_id = payload.get("jobId", "job_unknown")
    recipe = payload.get("recipe") or {}
    return render_recipe.remote(job_id, recipe)


@app.function(image=image)
@modal.fastapi_endpoint(method="POST")
def extract_audio_web(payload: dict) -> dict:
    job_id = payload.get("jobId", "extract_unknown")
    input_b64 = payload.get("inputB64") or ""
    filename = payload.get("filename") or "voice.m4a"
    return extract_audio_48k.remote(job_id, input_b64, filename)