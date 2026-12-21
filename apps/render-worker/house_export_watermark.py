"""Subtle corner watermark for free-trial exports."""
from __future__ import annotations

import subprocess
from pathlib import Path


def apply_r33l_watermark(
    input_mp4: Path,
    output_mp4: Path,
    *,
    crf: int = 15,
    preset: str = "medium",
) -> None:
    font = "/opt/cntnt/fonts/Inter-Black.ttf"
    if not Path(font).is_file():
        font = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
    draw = (
        "drawtext=fontfile='{font}':text='R33L':"
        "fontsize=28:fontcolor=white@0.35:"
        "x=w-tw-48:y=h-th-72"
    ).format(font=font.replace("'", "\\'"))
    cmd = [
        "ffmpeg",
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-i",
        str(input_mp4),
        "-vf",
        draw,
        "-c:v",
        "libx264",
        "-preset",
        preset,
        "-crf",
        str(crf),
        "-c:a",
        "copy",
        str(output_mp4),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if proc.returncode != 0:
        raise RuntimeError(proc.stderr or "watermark ffmpeg failed")