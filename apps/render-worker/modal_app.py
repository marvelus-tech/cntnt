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
import urllib.request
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

HOUSE_SECTIONS = ("hook", "body", "end")


@app.function(image=image, timeout=60 * 30, cpu=4, memory=8192)
def render_recipe(job_id: str, recipe: dict) -> dict:
    work = Path("/tmp") / job_id
    work.mkdir(parents=True, exist_ok=True)
    recipe_path = work / "recipe.json"
    recipe_path.write_text(json.dumps(recipe), encoding="utf-8")

    section_ranges = _house_section_ranges(recipe)
    render_sections = recipe.get("renderSections") or list(HOUSE_SECTIONS)
    if isinstance(render_sections, str):
        render_sections = [render_sections]

    plan = {
        "jobId": job_id,
        "durationSec": recipe.get("durationSec", 12),
        "fps": recipe.get("fps", 30),
        "renderPreset": recipe.get("renderPreset", "default"),
        "renderSections": render_sections,
        "sectionRanges": section_ranges,
        "videoGradeFilter": _house_video_filter(recipe, "body"),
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
    base_url = recipe.get("partialRenderBaseUrl")
    if section_ranges and render_sections:
        _render_house_segments(recipe, work, section_ranges, render_sections, base_url)
        _concat_house_output(recipe, work, section_ranges, out_mp4)
    else:
        _stub_mux(recipe, out_mp4, None)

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
    placeholder = Image.new("RGBA", (1080, 1920), (0, 0, 0, 0))
    buf = io.BytesIO()
    placeholder.save(buf, format="PNG")
    raw = buf.getvalue()
    for i, _kf in enumerate(plan.get("maskKeyframes", []) or [{"timeSec": 0}]):
        cut = remove(raw)
        (masks / f"mask_{i}.png").write_bytes(cut)


def _range_map(section_ranges: list[dict]) -> dict[str, dict]:
    return {r["section"]: r for r in section_ranges}


def _house_section_ranges(recipe: dict) -> list[dict]:
    """Mirror packages/edit-recipe resolveHouseSectionRanges (hook / body / end)."""
    house = recipe.get("houseProject") or {}
    duration = float(recipe.get("durationSec", 12))
    phrases = house.get("phrases") or []

    hook_end = None
    hook_cfg = house.get("hook") or {}
    if hook_cfg.get("hookEnd") is not None:
        hook_end = float(hook_cfg["hookEnd"])
    if hook_end is None:
        for shot in house.get("shots") or []:
            if shot.get("type") == "hook":
                hook_end = float(shot.get("t1", 0))
                break
    if hook_end is None:
        spans = _phrase_output_spans(phrases)
        hook_idxs = [i for i, p in enumerate(phrases) if p.get("kind") == "hook"]
        if hook_idxs:
            last_i = hook_idxs[-1]
            hook_end = spans[last_i]["outEnd"] + float(phrases[last_i].get("gapAfter", 0))
    hook_end = min(max(hook_end or 4.9, 0.05), duration)

    end_card = house.get("endCard") or {}
    end_hold = float(end_card.get("hold", 2))
    end_start = end_card.get("start")
    if end_start is None:
        spans = _phrase_output_spans(phrases)
        outro_idxs = [i for i, p in enumerate(phrases) if p.get("kind") == "outro"]
        if outro_idxs:
            end_start = spans[outro_idxs[0]]["outStart"]
        else:
            end_start = max(duration - end_hold, hook_end)
    end_start = min(max(float(end_start), hook_end), duration)
    end_end = min(duration, end_start + end_hold)
    body_end = max(end_start, hook_end)

    return [
        {"section": "hook", "startSec": 0.0, "endSec": hook_end},
        {"section": "body", "startSec": hook_end, "endSec": body_end},
        {"section": "end", "startSec": end_start, "endSec": end_end},
    ]


def _phrase_output_spans(phrases: list[dict]) -> list[dict]:
    t = 0.0
    spans = []
    for p in phrases:
        dur = float(p.get("e", 0)) - float(p.get("s", 0))
        out_start = t
        out_end = t + dur
        spans.append({"outStart": out_start, "outEnd": out_end})
        t = out_end + float(p.get("gapAfter", 0))
    return spans


def _house_video_filter(recipe: dict, section: str) -> str:
    """soshl-house grade (reference docs/reel-house-reference.md §5)."""
    preset = recipe.get("renderPreset", "default")
    if preset != "soshl-house":
        return "format=yuv420p"
    house = recipe.get("houseProject") or {}
    hook = house.get("hook") or {}
    grade = {
        "contrast": 1.08,
        "saturation": 1.1,
        "gamma": 0.97,
    }
    if section == "hook" and hook.get("grade"):
        grade = hook["grade"]
    parts = [
        f"eq=contrast={grade.get('contrast', 1.08)}",
        f"saturation={grade.get('saturation', 1.1)}",
        f"gamma={grade.get('gamma', 0.97)}",
    ]
    if grade.get("brightness") is not None:
        parts.append(f"brightness={grade['brightness']}")
    return ",".join(parts) + ",format=yuv420p"


def _download_base_mp4(url: str, dest: Path) -> None:
    urllib.request.urlretrieve(url, dest)


def _slice_segment(base: Path, start: float, end: float, out: Path) -> None:
    dur = max(0.05, end - start)
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-ss",
            str(start),
            "-i",
            str(base),
            "-t",
            str(dur),
            "-c",
            "copy",
            "-avoid_negative_ts",
            "make_zero",
            str(out),
        ],
        check=True,
    )


def _render_house_segments(
    recipe: dict,
    work: Path,
    section_ranges: list[dict],
    render_sections: list[str],
    base_url: str | None,
) -> None:
    rng = _range_map(section_ranges)
    base_mp4 = work / "base_full.mp4"
    has_base = False
    if base_url:
        try:
            _download_base_mp4(base_url, base_mp4)
            has_base = base_mp4.exists()
        except OSError:
            has_base = False

    for section in HOUSE_SECTIONS:
        seg_path = work / f"seg_{section}.mp4"
        r = rng[section]
        start = float(r["startSec"])
        end = float(r["endSec"])
        if section in render_sections:
            _stub_mux(recipe, seg_path, section)
        elif has_base:
            _slice_segment(base_mp4, start, end, seg_path)
        else:
            _stub_mux(recipe, seg_path, section)


def _concat_house_output(
    recipe: dict,
    work: Path,
    section_ranges: list[dict],
    out_mp4: Path,
) -> None:
    concat_list = work / "concat.txt"
    lines = []
    for section in HOUSE_SECTIONS:
        seg = work / f"seg_{section}.mp4"
        if seg.exists():
            lines.append(f"file '{seg}'")
    concat_list.write_text("\n".join(lines) + "\n", encoding="utf-8")

    video_only = work / "video_concat.mp4"
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(concat_list),
            "-c",
            "copy",
            str(video_only),
        ],
        check=True,
    )

    duration = float(recipe.get("durationSec", 12))
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(video_only),
            "-f",
            "lavfi",
            "-i",
            f"anullsrc=r=48000:cl=mono:d={duration}",
            "-map",
            "0:v",
            "-map",
            "1:a",
            "-c:v",
            "copy",
            "-c:a",
            "aac",
            "-b:a",
            "256k",
            "-ac",
            "2",
            "-shortest",
            "-movflags",
            "+faststart",
            str(out_mp4),
        ],
        check=True,
    )


def _stub_mux(recipe: dict, out_mp4: Path, section: str | None) -> None:
    """Minimal H.264 slate until render-core Remotion bundle is wired in CI."""
    duration = float(recipe.get("durationSec", 12))
    if section:
        rng = _range_map(_house_section_ranges(recipe))
        r = rng[section]
        duration = max(0.05, float(r["endSec"]) - float(r["startSec"]))
    vf = _house_video_filter(recipe, section or "body")
    color = "0x10110E"
    if section == "hook":
        color = "0x1a2244"
    elif section == "end":
        color = "0x0a0a0a"
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-f",
            "lavfi",
            "-i",
            f"color=c={color}:s=1080x1920:d={duration}",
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