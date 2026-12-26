"""House reel export orchestrator (Phase 3)."""
from __future__ import annotations

import os
from pathlib import Path
from typing import Any

from house_export_audio import build_master_audio
from house_export_captions import pipe_overlay_video
from house_export_media import materialize_clips
from house_export_duration import resolve_duration_from_recipe
from house_export_video import mux_av, render_timeline_video


def export_house_recipe(recipe: dict[str, Any], work: Path) -> tuple[Path, dict[str, Any]]:
    house = recipe.get("houseProject")
    if not house:
        raise ValueError("recipe.houseProject required for house export")

    token = os.environ.get("BLOB_READ_WRITE_TOKEN", "").strip() or None
    duration = resolve_duration_from_recipe(recipe)
    tier = recipe.get("houseExportTier") or (house.get("exportProfile") or {}).get(
        "tier", "master"
    )
    encode = _encode_for_tier(str(tier))
    crf = int(encode.get("crf", 15))
    preset = str(encode.get("preset", "medium"))

    local_clips = materialize_clips(recipe, work, token)
    if not local_clips:
        raise ValueError("export requires at least one clip URL in houseSourceUrls")

    visual = recipe.get("visual") if isinstance(recipe.get("visual"), dict) else {}
    color_grade = visual.get("colorGrade")
    if isinstance(color_grade, str) and color_grade:
        body_grade: dict[str, Any] | str = color_grade
    else:
        body_grade = visual.get("grade") or {
            "contrast": 1.08,
            "saturation": 1.1,
            "gamma": 0.97,
        }

    audio_wav, audio_manifest = build_master_audio(recipe, work, token)
    video_base = render_timeline_video(
        house,
        {k: v for k, v in local_clips.items()},
        body_grade,
        duration,
        work,
        crf,
        preset,
    )

    muxed = work / "muxed.mp4"
    mux_av(video_base, audio_wav, muxed, encode, duration_sec=duration)

    captions = house.get("captions") or []
    end_card = house.get("endCard")
    brand = house.get("brand") or {}
    final = work / "output.mp4"
    if captions or end_card:
        pipe_overlay_video(
            muxed,
            captions,
            end_card if isinstance(end_card, dict) else None,
            brand,
            duration,
            final,
            crf=crf,
            preset=preset,
            visual=visual or None,
        )
    else:
        final = muxed

    if recipe.get("exportWatermarked") or recipe.get("watermarked"):
        from house_export_watermark import apply_r33l_watermark

        wm_path = work / "output_watermarked.mp4"
        apply_r33l_watermark(final, wm_path, crf=crf, preset=preset)
        final = wm_path

    manifest = {
        "exportTier": tier,
        "encode": encode,
        **audio_manifest,
        "masterWavPath": str(audio_wav),
        "clipCount": len(local_clips),
        "captionBlocks": len(captions),
    }
    return final, manifest


def _encode_for_tier(tier: str) -> dict[str, Any]:
    encodes = {
        "master": {"crf": 15, "preset": "medium", "audioBitrate": "256k"},
        "chat": {"crf": 23, "preset": "slow", "audioBitrate": "256k"},
        "small": {
            "bitrate": "2200k",
            "preset": "medium",
            "audioBitrate": "128k",
            "crf": 23,
        },
    }
    return encodes.get(tier, encodes["master"])