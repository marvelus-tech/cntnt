"""
House reel voice stage 6 (reference docs/reel-house-reference.md §8.6).
Two-pass ffmpeg loudnorm + alimiter; optional ebur128 verification.
"""
from __future__ import annotations

import json
import re
import subprocess
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from house_audio_dsp import SAMPLE_RATE

# Keep aligned with @cntnt/render-core HOUSE_VOICE_V2_MASTER_* constants.
LOUDNORM_I = -14.0
LOUDNORM_TP = -1.0
LOUDNORM_LRA = 11.0
LOUDNORM_MEASURE_AF = (
    f"loudnorm=I={LOUDNORM_I}:TP={LOUDNORM_TP}:LRA={LOUDNORM_LRA}:print_format=json"
)
ALIMITER_AF = "alimiter=limit=0.891:attack=3:release=60:level=disabled"
EBUR128_PEAK_TARGET_DB = -1.0


@dataclass
class MasterLoudnessReport:
    stage6: bool = False
    master_integrated_lufs: float | None = None
    master_true_peak_db: float | None = None
    ebur128_peak_db: float | None = None
    ebur128_ok: bool | None = None
    notes: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {"stage6": self.stage6}
        if self.master_integrated_lufs is not None:
            out["masterIntegratedLufs"] = round(self.master_integrated_lufs, 2)
        if self.master_true_peak_db is not None:
            out["masterTruePeakDb"] = round(self.master_true_peak_db, 2)
        if self.ebur128_peak_db is not None:
            out["ebur128PeakDb"] = round(self.ebur128_peak_db, 2)
        if self.ebur128_ok is not None:
            out["ebur128Ok"] = self.ebur128_ok
        if self.notes:
            out["notes"] = self.notes
        return out


def build_two_pass_loudnorm_af(measured: dict[str, str]) -> str:
    keys = ("measured_I", "measured_TP", "measured_LRA", "measured_thresh", "offset")
    json_key = {
        "measured_I": "input_i",
        "measured_TP": "input_tp",
        "measured_LRA": "input_lra",
        "measured_thresh": "input_thresh",
        "offset": "target_offset",
    }
    loudnorm = f"loudnorm=I={LOUDNORM_I}:TP={LOUDNORM_TP}:LRA={LOUDNORM_LRA}"
    for key in keys:
        val = measured.get(key) or measured.get(json_key[key])
        if val is None:
            raise ValueError(f"loudnorm measure missing {key}")
        loudnorm += f":{key}={val}"
    loudnorm += ":linear=true"
    return f"{loudnorm},{ALIMITER_AF}"


def _parse_loudnorm_json(stderr: bytes) -> dict[str, str]:
    text = stderr.decode(errors="replace")
    match = re.search(r"\{[\s\S]*\}", text)
    if not match:
        raise RuntimeError("loudnorm measure: no JSON in ffmpeg stderr")
    data = json.loads(match.group(0))
    return {
        "measured_I": str(data["input_i"]),
        "measured_TP": str(data["input_tp"]),
        "measured_LRA": str(data["input_lra"]),
        "measured_thresh": str(data["input_thresh"]),
        "offset": str(data["target_offset"]),
        "output_i": str(data.get("output_i", data["input_i"])),
        "output_tp": str(data.get("output_tp", data["input_tp"])),
    }


def measure_loudnorm(in_wav: Path) -> dict[str, str]:
    proc = subprocess.run(
        [
            "ffmpeg",
            "-hide_banner",
            "-y",
            "-i",
            str(in_wav),
            "-af",
            LOUDNORM_MEASURE_AF,
            "-f",
            "null",
            "-",
        ],
        capture_output=True,
        check=False,
    )
    if proc.returncode != 0:
        raise RuntimeError(
            f"loudnorm measure failed: {proc.stderr.decode(errors='replace')[:500]}"
        )
    return _parse_loudnorm_json(proc.stderr)


def apply_master_loudnorm(in_wav: Path, out_wav: Path) -> dict[str, str]:
    measured = measure_loudnorm(in_wav)
    af = build_two_pass_loudnorm_af(measured)
    subprocess.run(
        [
            "ffmpeg",
            "-hide_banner",
            "-y",
            "-i",
            str(in_wav),
            "-af",
            af,
            "-ar",
            str(SAMPLE_RATE),
            "-ac",
            "1",
            "-c:a",
            "pcm_f32le",
            str(out_wav),
        ],
        check=True,
        capture_output=True,
    )
    return measured


def ebur128_peak_db(in_wav: Path) -> float | None:
    proc = subprocess.run(
        [
            "ffmpeg",
            "-hide_banner",
            "-y",
            "-i",
            str(in_wav),
            "-af",
            "ebur128=peak=true",
            "-f",
            "null",
            "-",
        ],
        capture_output=True,
        check=False,
    )
    text = proc.stderr.decode(errors="replace")
    for line in reversed(text.splitlines()):
        if "Peak:" in line:
            m = re.search(r"Peak:\s*([-\d.]+)", line)
            if m:
                return float(m.group(1))
        if "True peak" in line:
            m = re.search(r"True peak:\s*([-\d.]+)", line)
            if m:
                return float(m.group(1))
    return None


def master_assembled_voice(in_wav: Path, out_wav: Path) -> MasterLoudnessReport:
    report = MasterLoudnessReport()
    measured = apply_master_loudnorm(in_wav, out_wav)
    try:
        report.master_integrated_lufs = float(measured.get("output_i", LOUDNORM_I))
        report.master_true_peak_db = float(measured.get("output_tp", LOUDNORM_TP))
    except (TypeError, ValueError):
        report.notes.append("could not parse loudnorm output metrics")
    peak = ebur128_peak_db(out_wav)
    if peak is not None:
        report.ebur128_peak_db = peak
        report.ebur128_ok = peak <= EBUR128_PEAK_TARGET_DB + 0.1
    else:
        report.notes.append("ebur128 peak not parsed")
    report.stage6 = True
    return report