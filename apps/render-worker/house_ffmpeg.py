"""FFmpeg helpers: stderr in errors and voice stage-1 fallback."""
from __future__ import annotations

import subprocess
from pathlib import Path
from typing import Any, Sequence


class FfmpegFailedError(RuntimeError):
    def __init__(self, cmd: Sequence[str], returncode: int, stderr: str):
        self.cmd = list(cmd)
        self.returncode = returncode
        self.stderr = stderr
        tail = (stderr or "").strip()[-1200:]
        super().__init__(
            f"ffmpeg exit {returncode}"
            + (f": {tail}" if tail else "")
        )


def run_ffmpeg(cmd: Sequence[str], *, check: bool = True) -> subprocess.CompletedProcess[str]:
    proc = subprocess.run(
        list(cmd),
        capture_output=True,
        text=True,
        check=False,
    )
    if check and proc.returncode != 0:
        raise FfmpegFailedError(cmd, proc.returncode, proc.stderr or proc.stdout or "")
    return proc


def basic_voice_preprocess_af(take_id: str) -> str:
    gain = "10dB" if take_id == "outro" else "8dB"
    return f"volume={gain},highpass=f=80:poles=2,aresample=48000"


def extract_48k_mono_output_args(
    output_path: str,
    *,
    pcm_s16le: bool = False,
) -> list[str]:
    """PCM codec + sample_fmt must match (WAV mux rejects flt into pcm_s16le)."""
    if pcm_s16le:
        return [
            "-ac",
            "1",
            "-ar",
            "48000",
            "-c:a",
            "pcm_s16le",
            "-sample_fmt",
            "s16",
            output_path,
        ]
    return [
        "-ac",
        "1",
        "-ar",
        "48000",
        "-c:a",
        "pcm_f32le",
        "-sample_fmt",
        "flt",
        output_path,
    ]


def run_stage1_extract_with_fallback(
    input_path: Path | str,
    output_path: Path | str,
    take_id: str,
    stage1_af: str | None,
    *,
    pcm_s16le: bool = False,
) -> dict[str, Any]:
    """Apply optional stage-1 chain; on failure retry with basic highpass/volume."""
    inp = Path(input_path)
    out = Path(output_path)
    meta: dict[str, Any] = {"stage1": bool(stage1_af)}

    def _run(af: str | None) -> None:
        cmd: list[str] = ["ffmpeg", "-y", "-i", str(inp)]
        if af:
            cmd += ["-af", af]
        cmd += extract_48k_mono_output_args(str(out), pcm_s16le=pcm_s16le)
        run_ffmpeg(cmd)

    if stage1_af:
        try:
            _run(stage1_af)
            return meta
        except FfmpegFailedError as exc:
            meta["stage1Error"] = str(exc)[:500]
            meta["stage1Fallback"] = True
    else:
        meta["stage1"] = False

    _run(basic_voice_preprocess_af(take_id))
    meta["stage1"] = False
    return meta