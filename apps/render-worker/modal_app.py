"""
cntnt Modal render worker (Phase B).
Deploy: cd apps/render-worker && modal deploy modal_app.py

Image pins FFmpeg + Node 22 for Remotion headless render.
Set RENDER_REMBG=1 to enable rembg keyframe masks (Python).
"""
from __future__ import annotations

import base64
import json
import os
import subprocess
import time
import urllib.request
from pathlib import Path
from typing import Any

import modal

app = modal.App("cntnt-render")

_WORKER_DIR = Path(__file__).resolve().parent
_RNNOISE_MANIFEST = json.loads(
    (_WORKER_DIR / "rnnoise_models.json").read_text(encoding="utf-8")
)
RNNOISE_MODELS_DIR = _RNNOISE_MANIFEST["modelsDir"]


def _rnnoise_image_commands() -> list[str]:
    cmds = [f"mkdir -p {RNNOISE_MODELS_DIR}"]
    for entry in _RNNOISE_MANIFEST["models"]:
        dest = f"{RNNOISE_MODELS_DIR}/{entry['file']}"
        cmds.append(f"curl -fsSL -o {dest} {entry['url']}")
        cmds.append(f"echo '{entry['sha256']}  {dest}' | sha256sum -c -")
    cmds.append("ffmpeg -hide_banner -filters | grep -q arnndn")
    cmds.append(f"test -f {RNNOISE_MODELS_DIR}/bd.rnnn")
    cmds.append(f"test -f {RNNOISE_MODELS_DIR}/sh.rnnn")
    return cmds


def _font_image_commands() -> list[str]:
    """Static faces used by the caption packs. test -s fails the image if a file is empty."""
    fonts = (
        (
            "Inter-Black.ttf",
            "https://cdn.jsdelivr.net/fontsource/fonts/inter@5.2.8/latin-900-normal.ttf",
        ),
        (
            "InstrumentSerif-Regular.ttf",
            "https://raw.githubusercontent.com/google/fonts/main/ofl/instrumentserif/InstrumentSerif-Regular.ttf",
        ),
        (
            "InstrumentSerif-Italic.ttf",
            "https://raw.githubusercontent.com/google/fonts/main/ofl/instrumentserif/InstrumentSerif-Italic.ttf",
        ),
        (
            "Lora-Bold.ttf",
            "https://cdn.jsdelivr.net/fontsource/fonts/lora@5.2.8/latin-700-normal.ttf",
        ),
        (
            "JetBrainsMono-Medium.ttf",
            "https://raw.githubusercontent.com/JetBrains/JetBrainsMono/v2.304/fonts/ttf/JetBrainsMono-Medium.ttf",
        ),
    )
    cmds = ["mkdir -p /opt/cntnt/fonts"]
    for name, url in fonts:
        dest = f"/opt/cntnt/fonts/{name}"
        cmds.append(f"curl -fsSL -o {dest} {url}")
        cmds.append(f"test -s {dest}")
    return cmds


image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg", "curl", "ca-certificates")
    .pip_install("rembg", "pillow", "numpy", "fastapi", "scipy", "pyloudnorm")
    .run_commands(
        "curl -fsSL https://deb.nodesource.com/setup_22.x | bash -",
        "apt-get install -y nodejs",
        *_rnnoise_image_commands(),
        *_font_image_commands(),
    )
    # Single-file deploy lands modal_app.py at /root; bundle sibling worker assets.
    .add_local_file(
        _WORKER_DIR / "rnnoise_models.json",
        remote_path="/root/rnnoise_models.json",
    )
    .add_local_python_source("house_ffmpeg")
    .add_local_python_source("house_rnnoise")
    .add_local_python_source("house_audio_dsp")
    .add_local_python_source("house_audio_assembly")
    .add_local_python_source("house_audio_master")
    .add_local_python_source("visual_look")
    .add_local_python_source("house_export")
    .add_local_python_source("house_export_duration")
    .add_local_python_source("house_export_audio")
    .add_local_python_source("house_export_captions")
    .add_local_python_source("house_export_media")
    .add_local_python_source("house_export_video")
    .add_local_python_source("house_export_watermark")
    .add_local_python_source("house_export_qa")
    .add_local_python_source("house_media_probe")
    .add_local_python_source("ffprobe_entries")
    .add_local_python_source("house_quiet_stretches")
)

HOUSE_SECTIONS = ("hook", "body", "end")
HOUSE_WORKER_SECTIONS = ("hook", "rest", "end")

# Keep in sync with packages/render-core/src/houseAudio.ts
_STAGE1_MAIN = (
    "volume=8dB,highpass=f=80:poles=2,highpass=f=80:poles=2,"
    f"arnndn=m={RNNOISE_MODELS_DIR}/bd.rnnn:mix=0.8,"
    "asendcmd=c='0.15 afftdn sn start;1.30 afftdn sn stop',"
    "afftdn=nr=6:nf=-55:tn=0:ad=0.5:gs=8"
)
_STAGE1_OUTRO = (
    "volume=10dB,highpass=f=80:poles=2,highpass=f=80:poles=2,"
    f"arnndn=m={RNNOISE_MODELS_DIR}/bd.rnnn:mix=1.0,"
    f"arnndn=m={RNNOISE_MODELS_DIR}/sh.rnnn:mix=0.5,"
    "asendcmd=c='0.05 afftdn sn start;0.60 afftdn sn stop',"
    "afftdn=nr=8:nf=-55:tn=0:ad=0.5:gs=8"
)


def _house_audio_preset_v1() -> bool:
    raw = os.environ.get("SOSHL_HOUSE_AUDIO_PRESET", "").strip().lower()
    return raw in ("v1", "soshl_house_voice_v1")


def _house_stages23_enabled() -> bool:
    if _house_audio_preset_v1():
        return False
    raw = os.environ.get("HOUSE_AUDIO_STAGES_23", "1").strip().lower()
    return raw not in ("0", "false", "off")


def _house_stages45_enabled() -> bool:
    if _house_audio_preset_v1():
        return False
    raw = os.environ.get("HOUSE_AUDIO_STAGES_45", "1").strip().lower()
    return raw not in ("0", "false", "off")


def _house_stages6_enabled() -> bool:
    if _house_audio_preset_v1():
        return False
    raw = os.environ.get("HOUSE_AUDIO_STAGES_6", "1").strip().lower()
    return raw not in ("0", "false", "off")


def _house_stage1_filter(
    take_id: str, noise_window: tuple[float, float] | None = None
) -> str | None:
    if _house_audio_preset_v1():
        return None
    from house_rnnoise import resolve_rnnoise_models_dir, rnnoise_weights_ready

    if not rnnoise_weights_ready(resolve_rnnoise_models_dir()):
        return None
    base = _STAGE1_OUTRO if take_id == "outro" else _STAGE1_MAIN
    if not noise_window:
        return base
    start, end = noise_window
    return base.replace(
        "asendcmd=c='0.15 afftdn sn start;1.30 afftdn sn stop'",
        f"asendcmd=c='{start:.2f} afftdn sn start;{end:.2f} afftdn sn stop'",
    ).replace(
        "asendcmd=c='0.05 afftdn sn start;0.60 afftdn sn stop'",
        f"asendcmd=c='{start:.2f} afftdn sn start;{end:.2f} afftdn sn stop'",
    )


def probe_media_impl(
    job_id: str,
    input_b64: str,
    filename: str,
    logical_path: str = "",
    input_url: str = "",
    *,
    runner: str = "remote",
) -> dict[str, Any]:
    import base64

    from house_media_probe import probe_file

    work = Path("/tmp") / f"probe_{job_id}"
    work.mkdir(parents=True, exist_ok=True)
    safe = "".join(c for c in filename if c.isalnum() or c in "._-") or "input.bin"
    input_path = work / safe
    url = (input_url or "").strip()
    if url.startswith("https://"):
        if "blob.vercel-storage.com" not in url:
            return {
                "jobId": job_id,
                "status": "error",
                "error": "inputUrl host not allowed",
                "probeRunner": runner,
            }
        raw = _download_https_blob(url, timeout_s=90.0)
        input_path.write_bytes(raw)
    elif input_b64:
        input_path.write_bytes(base64.b64decode(input_b64))
    else:
        return {
            "jobId": job_id,
            "status": "error",
            "error": "missing inputB64 or inputUrl",
            "probeRunner": runner,
        }
    path = logical_path or filename
    probe = probe_file(path, input_path)
    return {
        "jobId": job_id,
        "status": "ready",
        "probe": probe,
        "ffprobe": probe.get("ffprobe"),
        "probeRunner": runner,
    }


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

    export_tier = _house_export_tier(recipe)
    plan = {
        "jobId": job_id,
        "durationSec": recipe.get("durationSec", 60),
        "fps": recipe.get("fps", 30),
        "renderPreset": recipe.get("renderPreset", "default"),
        "renderSections": render_sections,
        "workerSectionKeys": [
            "hook" if s == "hook" else "end" if s == "end" else "rest"
            for s in render_sections
        ],
        "sectionRanges": section_ranges,
        "houseExportTier": export_tier,
        "houseExportEncode": _house_export_encode(export_tier),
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
    export_manifest: dict = {}
    house = recipe.get("houseProject")
    if house:
        from house_export import export_house_recipe

        rendered, export_manifest = export_house_recipe(recipe, work)
        base_url = recipe.get("partialRenderBaseUrl")
        if (
            base_url
            and render_sections
            and set(render_sections) != set(HOUSE_SECTIONS)
        ):
            _merge_partial_house_video(
                work, section_ranges, render_sections, base_url, rendered, out_mp4
            )
        else:
            out_mp4 = rendered
    else:
        raise ValueError("recipe requires houseProject for export")

    from house_export_qa import run_export_qa

    master_wav = None
    if export_manifest.get("masterWavPath"):
        master_wav = Path(str(export_manifest["masterWavPath"]))
    qa_gates = run_export_qa(out_mp4, recipe, master_wav)
    plan["qaGates"] = qa_gates
    plan["ffmpegVersion"] = qa_gates.get("ffmpegVersion")
    if export_manifest:
        plan["audioAssembly"] = export_manifest.get("audioAssembly")
        plan["audioReports"] = export_manifest.get("audioReports")
        plan["houseExportManifest"] = export_manifest

    if not qa_gates.get("pass"):
        return {
            "jobId": job_id,
            "outputPath": str(out_mp4),
            "outputMp4Url": None,
            "status": "failed",
            "error": "; ".join((qa_gates.get("failures") or [])[:6]),
            "plan": plan,
        }

    output_mp4_url = _upload_mp4_to_vercel_blob(job_id, out_mp4)

    result: dict[str, Any] = {
        "jobId": job_id,
        "outputPath": str(out_mp4),
        "outputMp4Url": output_mp4_url,
        "status": "succeeded",
        "plan": plan,
    }
    if not output_mp4_url and not os.environ.get("BLOB_READ_WRITE_TOKEN", "").strip():
        result["outputMp4Base64"] = base64.b64encode(out_mp4.read_bytes()).decode(
            "ascii"
        )
    return result


def _upload_mp4_to_vercel_blob(
    job_id: str,
    mp4_path: Path,
    *,
    pathname: str | None = None,
) -> str | None:
    """Upload rendered MP4 to Vercel Blob when BLOB_READ_WRITE_TOKEN is on the worker."""
    token = os.environ.get("BLOB_READ_WRITE_TOKEN", "").strip()
    if not token or not mp4_path.is_file():
        return None
    access = os.environ.get("BLOB_ACCESS", "public").strip().lower()
    if access not in ("public", "private"):
        access = "public"
    blob_path = pathname or f"media-outputs/{job_id}.mp4"
    data = mp4_path.read_bytes()
    try:
        req = urllib.request.Request(
            f"https://blob.vercel-storage.com/{blob_path}",
            data=data,
            method="PUT",
            headers={
                "Authorization": f"Bearer {token}",
                "x-vercel-blob-access": access,
                "Content-Type": "video/mp4",
            },
        )
        with urllib.request.urlopen(req, timeout=120) as resp:
            body = json.loads(resp.read().decode("utf-8"))
        url = body.get("url")
        return url if isinstance(url, str) else None
    except Exception:
        return None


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
    out: dict[str, dict] = {}
    for r in section_ranges:
        out[r["section"]] = r
        if r["section"] == "body":
            out["rest"] = r
    return out


def _house_export_tier(recipe: dict) -> str:
    tier = recipe.get("houseExportTier")
    house = recipe.get("houseProject") or {}
    profile = house.get("exportProfile") or {}
    return tier or profile.get("tier") or "master"


def _house_export_encode(tier: str) -> dict:
    encodes = {
        "master": {
            "crf": 15,
            "preset": "medium",
            "audioBitrate": "256k",
        },
        "chat": {
            "crf": 23,
            "preset": "slow",
            "maxrate": "9M",
            "bufsize": "18M",
            "audioCopy": True,
        },
        "small": {
            "bitrate": "2200k",
            "maxrate": "2200k",
            "bufsize": "4400k",
            "preset": "medium",
            "audioBitrate": "128k",
        },
    }
    return {"tier": tier, **encodes.get(tier, encodes["master"])}


def _house_section_ranges(recipe: dict) -> list[dict]:
    """Mirror packages/edit-recipe resolveHouseSectionRanges (hook / body / end)."""
    house = recipe.get("houseProject") or {}
    duration = float(recipe.get("durationSec", 60))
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
    """Named colorGrade, else legacy eq. LIMITED_YUV420P stays last so range is tv."""
    from house_export_video import LIMITED_YUV420P_FILTER, _video_grade_filter

    visual = recipe.get("visual") if isinstance(recipe.get("visual"), dict) else {}
    color_grade = visual.get("colorGrade")
    preset = recipe.get("renderPreset", "default")
    if isinstance(color_grade, str) and color_grade:
        grade: Any = color_grade
    elif preset != "soshl-house":
        return LIMITED_YUV420P_FILTER
    else:
        house = recipe.get("houseProject") or {}
        hook = house.get("hook") or {}
        grade = visual.get("grade") or {
            "contrast": 1.08,
            "saturation": 1.1,
            "gamma": 0.97,
        }
        if section == "hook" and isinstance(hook.get("grade"), dict):
            grade = hook["grade"]
    return f"{_video_grade_filter(grade)},{LIMITED_YUV420P_FILTER}"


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


def _merge_partial_house_video(
    work: Path,
    section_ranges: list[dict],
    render_sections: list[str],
    base_url: str,
    fresh_mp4: Path,
    out_mp4: Path,
) -> None:
    """Reuse untouched hook/body/end slices from a prior export MP4."""
    prior = work / "prior_export.mp4"
    _download_base_mp4(base_url, prior)
    rng = _range_map(section_ranges)
    for section in HOUSE_SECTIONS:
        seg_path = work / f"seg_{section}.mp4"
        r = rng[section]
        src = fresh_mp4 if section in render_sections else prior
        _slice_segment(src, float(r["startSec"]), float(r["endSec"]), seg_path)

    concat_list = work / "partial_concat.txt"
    concat_list.write_text(
        "\n".join(
            f"file '{work / f'seg_{s}.mp4'}'"
            for s in HOUSE_SECTIONS
            if (work / f"seg_{s}.mp4").exists()
        )
        + "\n",
        encoding="utf-8",
    )
    video_only = work / "partial_video.mp4"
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
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(video_only),
            "-i",
            str(fresh_mp4),
            "-map",
            "0:v",
            "-map",
            "1:a?",
            "-c:v",
            "copy",
            "-c:a",
            "copy",
            "-shortest",
            "-movflags",
            "+faststart",
            str(out_mp4),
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

    duration = float(recipe.get("durationSec", 60))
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
    duration = float(recipe.get("durationSec", 60))
    encode = _house_export_encode(_house_export_tier(recipe))
    studio_section = section
    if section == "rest":
        studio_section = "body"
    if section:
        rng = _range_map(_house_section_ranges(recipe))
        r = rng[section]
        duration = max(0.05, float(r["endSec"]) - float(r["startSec"]))
    vf = _house_video_filter(recipe, studio_section or "body")
    color = "0x10110E"
    if section == "hook":
        color = "0x1a2244"
    elif section in ("end",):
        color = "0x0a0a0a"
    elif section in ("rest", "body"):
        color = "0x142116"
    video_args = [
        "-c:v",
        "libx264",
        "-preset",
        encode.get("preset", "medium"),
        "-profile:v",
        "high",
        "-pix_fmt",
        "yuv420p",
    ]
    if encode.get("bitrate"):
        video_args += [
            "-b:v",
            encode["bitrate"],
            "-maxrate",
            encode.get("maxrate", encode["bitrate"]),
            "-bufsize",
            encode.get("bufsize", "4400k"),
        ]
    else:
        video_args += ["-crf", str(encode.get("crf", 18))]
        if encode.get("maxrate"):
            video_args += [
                "-maxrate",
                encode["maxrate"],
                "-bufsize",
                encode.get("bufsize", "18M"),
            ]
    audio_bitrate = encode.get("audioBitrate", "256k")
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
            *video_args,
            "-c:a",
            "aac",
            "-b:a",
            audio_bitrate,
            "-ac",
            "2",
            str(out_mp4),
        ],
        check=True,
    )


def _download_https_blob(url: str, timeout_s: float = 90.0) -> bytes:
    """Fetch trusted studio / Vercel Blob URLs from the worker (public or token-backed)."""
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "cntnt-modal-extract/1",
            "Accept": "*/*",
        },
        method="GET",
    )
    token = os.environ.get("BLOB_READ_WRITE_TOKEN", "").strip()
    if token and "blob.vercel-storage.com" in url:
        req.add_header("Authorization", f"Bearer {token}")
    with urllib.request.urlopen(req, timeout=timeout_s) as resp:
        return resp.read()


def _log_extract_timing(payload: dict[str, Any]) -> None:
    print(json.dumps(payload, separators=(",", ":")), flush=True)


def extract_audio_48k_impl(
    job_id: str,
    input_b64: str,
    filename: str,
    take_id: str = "main",
    input_url: str = "",
    *,
    runner: str = "remote",
) -> dict:
    """48 kHz mono WAV extract for house reel ingest (reference §5 + §8.1 stage 1)."""
    import base64

    t_total = time.perf_counter()
    timing_ms: dict[str, int] = {}
    work = Path("/tmp") / f"extract_{job_id}"
    work.mkdir(parents=True, exist_ok=True)
    safe = "".join(c for c in filename if c.isalnum() or c in "._-") or "input.bin"
    input_path = work / safe
    output_path = work / "out_48k.wav"
    url = (input_url or "").strip()
    input_bytes = 0

    t_input = time.perf_counter()
    if url.startswith("https://"):
        if "blob.vercel-storage.com" not in url:
            return {
                "jobId": job_id,
                "status": "error",
                "error": "inputUrl host not allowed",
                "extractRunner": runner,
            }
        try:
            raw = _download_https_blob(url, timeout_s=90.0)
            input_path.write_bytes(raw)
            input_bytes = len(raw)
        except Exception as exc:  # noqa: BLE001
            return {
                "jobId": job_id,
                "status": "error",
                "error": f"inputUrl fetch failed: {exc}",
                "extractRunner": runner,
            }
    elif input_b64:
        raw = base64.b64decode(input_b64)
        input_bytes = len(raw)
        input_path.write_bytes(raw)
    else:
        return {
            "jobId": job_id,
            "status": "error",
            "error": "missing inputB64 or inputUrl",
            "extractRunner": runner,
        }
    timing_ms["input"] = int((time.perf_counter() - t_input) * 1000)

    plain_path = work / "plain_48k.wav"
    from house_ffmpeg import extract_48k_mono_output_args, run_ffmpeg

    run_ffmpeg(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(input_path),
            *extract_48k_mono_output_args(str(plain_path), pcm_s16le=True),
        ],
    )
    quiet_stretches: list[list[float]] = []
    noise_window: tuple[float, float] | None = None
    try:
        from house_quiet_stretches import (
            detect_quiet_stretches,
            load_wav_mono_float,
            pick_stage1_noise_window,
        )

        samples, sr = load_wav_mono_float(plain_path)
        if sr != 48_000:
            samples = samples  # noqa: F841 — future resample hook
        stretches = detect_quiet_stretches(samples, 48_000)
        quiet_stretches = [[a, b] for a, b in stretches]
        noise_window = pick_stage1_noise_window(stretches, take_id)
    except Exception:
        quiet_stretches = []
        noise_window = None

    stage1 = _house_stage1_filter(take_id, noise_window)
    t_ffmpeg = time.perf_counter()
    from house_ffmpeg import run_stage1_extract_with_fallback

    stage_meta = run_stage1_extract_with_fallback(
        plain_path,
        output_path,
        take_id,
        stage1,
        pcm_s16le=True,
    )
    timing_ms["ffmpeg"] = int((time.perf_counter() - t_ffmpeg) * 1000)

    t_enc = time.perf_counter()
    wav_bytes = output_path.read_bytes()
    wav_b64 = base64.b64encode(wav_bytes).decode("ascii")
    timing_ms["encodeB64"] = int((time.perf_counter() - t_enc) * 1000)
    timing_ms["total"] = int((time.perf_counter() - t_total) * 1000)

    meta = {
        "stage1": stage_meta.get("stage1", bool(stage1)),
        "stage1Fallback": stage_meta.get("stage1Fallback"),
        "stage1Error": stage_meta.get("stage1Error"),
        "takeId": take_id,
        "quietStretches": quiet_stretches,
        "noiseProfileWindow": list(noise_window) if noise_window else None,
        "stages23Available": _house_stages23_enabled(),
        "stages45Available": _house_stages45_enabled(),
        "stages6Available": _house_stages6_enabled(),
        "timingMs": timing_ms,
        "extractRunner": runner,
        "inputBytes": input_bytes,
    }
    _log_extract_timing(
        {
            "event": "cntnt_extract_audio_timing",
            "jobId": job_id,
            "runner": runner,
            "inputBytes": input_bytes,
            "stage1": bool(stage1),
            "timingMs": timing_ms,
        }
    )
    return {"jobId": job_id, "status": "ready", "wavB64": wav_b64, **meta}


@app.function(
    image=image,
    timeout=60 * 10,
    cpu=2,
    memory=4096,
    min_containers=0,
)
def extract_audio_48k(
    job_id: str,
    input_b64: str,
    filename: str,
    take_id: str = "main",
    input_url: str = "",
) -> dict:
    return extract_audio_48k_impl(
        job_id,
        input_b64,
        filename,
        take_id,
        input_url,
        runner="remote",
    )


@app.function(image=image, timeout=60 * 15, cpu=4, memory=8192)
def process_house_voice_stages23(job_id: str, takes_payload: dict) -> dict:
    """
    Stages 2–3 (LTAS tone match + de-ess/compress) on stage-1 WAVs.
    POST body: { takes: [{ takeId, wavB64 }] }
    """
    import base64

    from house_audio_dsp import process_takes_stage23

    if not _house_stages23_enabled():
        return {
            "jobId": job_id,
            "status": "skipped",
            "reason": "HOUSE_AUDIO_STAGES_23 disabled or SOSHL_HOUSE_AUDIO_PRESET=v1",
            "audioReports": [],
            "takes": [],
        }

    work = Path("/tmp") / f"st23_{job_id}"
    work.mkdir(parents=True, exist_ok=True)
    takes_in = takes_payload.get("takes") or []
    paths: list[dict[str, str]] = []
    for row in takes_in:
        take_id = str(row.get("takeId") or "main")
        wav_b64 = row.get("wavB64") or ""
        if not wav_b64:
            continue
        path = work / f"{take_id}_stage1.wav"
        path.write_bytes(base64.b64decode(wav_b64))
        paths.append({"takeId": take_id, "wavPath": str(path)})

    if not paths:
        return {
            "jobId": job_id,
            "status": "error",
            "error": "no takes with wavB64",
            "audioReports": [],
            "takes": [],
        }

    outputs, reports = process_takes_stage23(paths, work)
    takes_out = []
    for row in outputs:
        wav_b64 = base64.b64encode(Path(row["wavPath"]).read_bytes()).decode("ascii")
        takes_out.append({"takeId": row["takeId"], "wavB64": wav_b64})
    return {
        "jobId": job_id,
        "status": "ready",
        "takes": takes_out,
        "audioReports": reports,
    }


@app.function(image=image)
@modal.fastapi_endpoint(method="POST")
def house_voice_stages23_web(payload: dict) -> dict:
    job_id = payload.get("jobId", "st23_unknown")
    return process_house_voice_stages23.remote(job_id, payload)


@app.function(image=image, timeout=60 * 20, cpu=4, memory=8192)
def process_house_voice_assemble(job_id: str, payload: dict) -> dict:
    """Stages 4–5: phrase bed assembly + optional whoosh SFX."""
    import base64

    from house_audio_assembly import assemble_from_payload

    if not _house_stages45_enabled():
        return {
            "jobId": job_id,
            "status": "skipped",
            "reason": "HOUSE_AUDIO_STAGES_45 disabled or SOSHL_HOUSE_AUDIO_PRESET=v1",
        }

    work = Path("/tmp") / f"asm_{job_id}"
    work.mkdir(parents=True, exist_ok=True)
    out_path, report = assemble_from_payload(payload, work)
    if _house_stages6_enabled():
        from house_audio_master import master_assembled_voice

        mastered = work / "house_voice_master_stage6.wav"
        master_report = master_assembled_voice(out_path, mastered)
        out_path = mastered
        report = {**report, **master_report.to_dict()}

    wav_b64 = base64.b64encode(out_path.read_bytes()).decode("ascii")
    audio_reports = [
        {
            "takeId": "main",
            "stage4": report.get("stage4"),
            "stage5": report.get("stage5"),
            "stage6": report.get("stage6"),
            "whooshCount": report.get("whooshCount"),
            "masterIntegratedLufs": report.get("masterIntegratedLufs"),
            "masterTruePeakDb": report.get("masterTruePeakDb"),
            "ebur128PeakDb": report.get("ebur128PeakDb"),
            "ebur128Ok": report.get("ebur128Ok"),
            "notes": report.get("notes"),
        }
    ]
    return {
        "jobId": job_id,
        "status": "ready",
        "wavB64": wav_b64,
        "audioAssembly": report,
        "audioReports": audio_reports,
    }


@app.function(image=image)
@modal.fastapi_endpoint(method="POST")
def house_voice_assemble_web(payload: dict) -> dict:
    job_id = payload.get("jobId", "assemble_unknown")
    return process_house_voice_assemble.remote(job_id, payload)


def preview_clip_h264_impl(
    job_id: str,
    input_url: str,
    filename: str = "clip.mov",
    max_sec: float = 45.0,
) -> dict[str, Any]:
    """Browser-playable H.264 proxy for QuickTime / HEVC sources (Studio preview)."""
    work = Path("/tmp") / f"preview_{job_id}"
    work.mkdir(parents=True, exist_ok=True)
    url = (input_url or "").strip()
    if not url.startswith("https://") or "blob.vercel-storage.com" not in url:
        return {
            "jobId": job_id,
            "status": "error",
            "error": "inputUrl must be a trusted Vercel Blob HTTPS URL",
        }
    safe = "".join(c for c in filename if c.isalnum() or c in "._-") or "clip.bin"
    input_path = work / safe
    try:
        input_path.write_bytes(_download_https_blob(url, timeout_s=120.0))
    except Exception as exc:  # noqa: BLE001
        return {
            "jobId": job_id,
            "status": "error",
            "error": f"inputUrl fetch failed: {exc}",
        }

    out_mp4 = work / "browser_preview.mp4"
    dur = max(1.0, min(float(max_sec), 120.0))
    try:
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-i",
                str(input_path),
                "-t",
                str(dur),
                "-vf",
                "scale=540:-2:flags=lanczos,format=yuv420p",
                "-c:v",
                "libx264",
                "-preset",
                "veryfast",
                "-crf",
                "26",
                "-an",
                "-movflags",
                "+faststart",
                str(out_mp4),
            ],
            check=True,
            capture_output=True,
            text=True,
        )
    except subprocess.CalledProcessError as exc:
        return {
            "jobId": job_id,
            "status": "error",
            "error": (exc.stderr or exc.stdout or str(exc))[:500],
        }

    preview_url = _upload_mp4_to_vercel_blob(
        job_id,
        out_mp4,
        pathname=f"media-preview/{job_id}.mp4",
    )
    if preview_url:
        return {
            "jobId": job_id,
            "status": "ready",
            "previewMp4Url": preview_url,
        }
    if not os.environ.get("BLOB_READ_WRITE_TOKEN", "").strip():
        return {
            "jobId": job_id,
            "status": "ready",
            "previewMp4Base64": base64.b64encode(out_mp4.read_bytes()).decode("ascii"),
        }
    return {
        "jobId": job_id,
        "status": "error",
        "error": "preview upload failed (BLOB_READ_WRITE_TOKEN on worker invalid or upload error)",
    }


@app.function(
    image=image,
    timeout=60 * 15,
    cpu=2,
    memory=4096,
    min_containers=0,
)
@modal.fastapi_endpoint(method="POST")
def preview_clip_web(payload: dict) -> dict:
    job_id = str(payload.get("jobId") or f"preview_{int(time.time())}")
    return preview_clip_h264_impl(
        job_id,
        str(payload.get("inputUrl") or ""),
        str(payload.get("filename") or "clip.mov"),
        float(payload.get("maxSec") or 45.0),
    )


@app.function(image=image, timeout=60 * 35, cpu=2, memory=4096)
@modal.fastapi_endpoint(method="POST")
def render_web(payload: dict) -> dict:
    job_id = payload.get("jobId", "job_unknown")
    recipe = payload.get("recipe") or {}
    if not isinstance(recipe, dict):
        return {
            "jobId": job_id,
            "status": "failed",
            "error": "recipe must be an object",
            "outputMp4Url": None,
        }
    try:
        return render_recipe.remote(job_id, recipe)
    except Exception as exc:  # noqa: BLE001
        return {
            "jobId": job_id,
            "status": "failed",
            "error": str(exc)[:500],
            "outputMp4Url": None,
        }


@app.function(
    image=image,
    timeout=60 * 10,
    cpu=2,
    memory=4096,
    min_containers=0,
)
@modal.fastapi_endpoint(method="POST")
def extract_audio_web(payload: dict) -> dict:
    job_id = payload.get("jobId", "extract_unknown")
    input_b64 = payload.get("inputB64") or ""
    input_url = payload.get("inputUrl") or ""
    filename = payload.get("filename") or "voice.m4a"
    take_id = payload.get("takeId") or "main"
    # Run ffmpeg in this container (min_containers=0; scale to zero when idle).
    return extract_audio_48k_impl(
        job_id,
        input_b64,
        filename,
        take_id,
        input_url,
        runner="web",
    )


@app.function(
    image=image,
    timeout=60 * 5,
    cpu=2,
    memory=2048,
    min_containers=0,
)
@modal.fastapi_endpoint(method="POST")
def probe_media_web(payload: dict) -> dict:
    job_id = payload.get("jobId", "probe_unknown")
    return probe_media_impl(
        job_id,
        payload.get("inputB64") or "",
        payload.get("filename") or "media.bin",
        payload.get("logicalPath") or payload.get("filename") or "media.bin",
        payload.get("inputUrl") or "",
        runner="web",
    )