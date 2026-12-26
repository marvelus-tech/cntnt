"""
House reel voice stages 4–5 (reference docs/reel-house-reference.md §8.4–8.5).
Assumes stage-3 per-take WAVs; outputs assembled master mono 48 kHz float32.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np
from scipy.io import wavfile

from house_audio_dsp import SAMPLE_RATE, read_wav_float32, write_wav_float32

PHRASE_LEAD_SEC = 0.08
PHRASE_TAIL_SEC = 0.12
MIN_PHRASE_LUFS_SEC = 0.45
PHRASE_GAIN_SCALE = 0.7
PHRASE_GAIN_CLIP_DB = 3.0

BED_FFT = 2048
BED_SMOOTH_BINS = 17
BED_SEED = 11
BED_START_LEVEL = 0.30
BED_FADE_IN_SEC = 0.15
BED_FADE_OUT_SEC = 0.50
BED_NOISE_HEADROOM_DB = 0.5
VOICE_MASTER_END_FADE_SEC = 0.05

WHOOSH_DURATION_SEC = 0.34
WHOOSH_SEED = 7
WHOOSH_PRE_SEC = 0.20
WHOOSH_PEAK_DBFS = -23.0


@dataclass
class AssemblyReport:
    stage4: bool = False
    stage5: bool = False
    duration_sec: float = 0.0
    whoosh_enabled: bool = True
    whoosh_count: int = 0
    notes: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "stage4": self.stage4,
            "stage5": self.stage5,
            "durationSec": round(self.duration_sec, 3),
            "whooshEnabled": self.whoosh_enabled,
            "whooshCount": self.whoosh_count,
            "notes": self.notes,
        }


def _raised_cosine(n: int, fade_in: bool) -> np.ndarray:
    if n <= 0:
        return np.array([], dtype=np.float64)
    t = np.linspace(0.0, 1.0, n, dtype=np.float64)
    if fade_in:
        return 0.5 * (1.0 - np.cos(np.pi * t))
    return 0.5 * (1.0 + np.cos(np.pi * t))


def _integrated_lufs(chunk: np.ndarray, sr: int) -> float | None:
    import pyloudnorm as pyln

    if len(chunk) < int(sr * 0.1):
        return None
    meter = pyln.Meter(sr)
    loud = meter.integrated_loudness(chunk)
    return float(loud) if np.isfinite(loud) else None


def _phrase_gain_db(chunk: np.ndarray, target_lufs: float, kind: str, sr: int) -> float:
    if kind == "laugh" or len(chunk) < int(MIN_PHRASE_LUFS_SEC * sr):
        return 0.0
    loud = _integrated_lufs(chunk, sr)
    if loud is None:
        return 0.0
    raw = PHRASE_GAIN_SCALE * (target_lufs - loud)
    return float(np.clip(raw, -PHRASE_GAIN_CLIP_DB, PHRASE_GAIN_CLIP_DB))


def _avg_magnitude_spectrum(segments: list[np.ndarray], sr: int) -> np.ndarray:
    specs: list[np.ndarray] = []
    win = np.hanning(BED_FFT)
    for seg in segments:
        for start in range(0, len(seg) - BED_FFT, BED_FFT // 2):
            frame = seg[start : start + BED_FFT] * win
            spec = np.abs(np.fft.rfft(frame))
            specs.append(spec)
    if not specs:
        rng = np.random.default_rng(BED_SEED)
        return np.ones(BED_FFT // 2 + 1) * 1e-4 * (1 + rng.random(BED_FFT // 2 + 1))
    avg = np.mean(np.stack(specs, axis=0), axis=0)
    kernel = np.ones(BED_SMOOTH_BINS) / BED_SMOOTH_BINS
    return np.convolve(avg, kernel, mode="same")


def _resynth_bed(
    length: int, mag: np.ndarray, sr: int, seed: int = BED_SEED
) -> np.ndarray:
    rng = np.random.default_rng(seed)
    hop = BED_FFT // 2
    out = np.zeros(length + BED_FFT, dtype=np.float64)
    window = np.hanning(BED_FFT)
    n_frames = max(1, (length + hop - 1) // hop)
    for i in range(n_frames):
        phases = rng.uniform(0, 2 * np.pi, len(mag))
        spec = mag * np.exp(1j * phases)
        frame = np.fft.irfft(spec, n=BED_FFT) * window
        pos = i * hop
        out[pos : pos + BED_FFT] += frame
    return out[:length]


def _noise_floor_db(audio: np.ndarray) -> float:
    rms = np.sqrt(np.mean(audio * audio) + 1e-20)
    return 20 * np.log10(rms + 1e-20)


def build_room_tone_bed(
    main: np.ndarray,
    quiet_stretches: list[tuple[float, float]],
    timeline_len: int,
    floors_db: list[float],
    sr: int = SAMPLE_RATE,
) -> np.ndarray:
    segments: list[np.ndarray] = []
    for start, end in quiet_stretches:
        a = int(start * sr)
        b = min(len(main), int(end * sr))
        if b > a:
            segments.append(main[a:b])
    mag = _avg_magnitude_spectrum(segments, sr)
    bed = _resynth_bed(timeline_len, mag, sr)
    target_db = max(floors_db) + BED_NOISE_HEADROOM_DB if floors_db else -60.0
    current_db = _noise_floor_db(bed)
    bed *= 10 ** ((target_db - current_db) / 20)
    bed *= BED_START_LEVEL
    fade_in = int(BED_FADE_IN_SEC * sr)
    fade_out = int(BED_FADE_OUT_SEC * sr)
    if fade_in > 0:
        bed[:fade_in] *= _raised_cosine(fade_in, True)
    if fade_out > 0:
        bed[-fade_out:] *= _raised_cosine(fade_out, False)
    return bed


def synthesize_whoosh(sr: int = SAMPLE_RATE) -> np.ndarray:
    n = int(WHOOSH_DURATION_SEC * sr)
    rng = np.random.default_rng(WHOOSH_SEED)
    white = rng.standard_normal(n)
    out = np.zeros(n, dtype=np.float64)
    y = 0.0
    for i in range(n):
        alpha = 0.015 + (0.30 - 0.015) * ((i / max(1, n - 1)) ** 0.7)
        y = alpha * white[i] + (1.0 - alpha) * y
        out[i] = y
    env = np.sin(np.pi * np.linspace(0.0, 1.0, n)) ** 2
    out *= env
    peak = 10 ** (WHOOSH_PEAK_DBFS / 20)
    out = out / (np.max(np.abs(out)) + 1e-12) * peak
    return out


def add_whooshes(
    master: np.ndarray,
    cut_times: list[float],
    enabled: bool,
    sr: int = SAMPLE_RATE,
) -> tuple[np.ndarray, int]:
    if not enabled or not cut_times:
        return master, 0
    whoosh = synthesize_whoosh(sr)
    wlen = len(whoosh)
    count = 0
    for t in cut_times:
        start = int((t - WHOOSH_PRE_SEC) * sr)
        if start + wlen <= 0 or start >= len(master):
            continue
        end = min(len(master), start + wlen)
        w_start = max(0, -start)
        w_end = w_start + (end - max(0, start))
        master[max(0, start) : end] += whoosh[w_start:w_end]
        count += 1
    return master, count


def assemble_house_voice_master(
    takes: dict[str, np.ndarray],
    phrases: list[dict[str, Any]],
    duration_sec: float,
    *,
    quiet_stretches: list[tuple[float, float]] | None = None,
    whoosh_enabled: bool = True,
    cut_times: list[float] | None = None,
    sr: int = SAMPLE_RATE,
) -> tuple[np.ndarray, AssemblyReport]:
    report = AssemblyReport(whoosh_enabled=whoosh_enabled)
    if not phrases:
        raise ValueError("phrases required for assembly")

    spans_end = max(
        float(p.get("outEnd", 0.0)) + PHRASE_TAIL_SEC for p in phrases
    )
    timeline_len = int(max(duration_sec, spans_end) * sr) + 1
    main = takes.get("main")
    if main is None:
        main = next(iter(takes.values()))
    stretches = quiet_stretches or []
    floors = [_noise_floor_db(audio) for audio in takes.values()]
    bed = build_room_tone_bed(main, stretches, timeline_len, floors, sr)
    master = bed.copy()

    loudness_samples: list[tuple[float, str, np.ndarray]] = []
    for p in phrases:
        take_id = str(p.get("takeId") or p.get("src") or "main")
        audio = takes.get(take_id)
        if audio is None:
            continue
        s = float(p["s"])
        e = float(p["e"])
        a = int(s * sr)
        b = int(e * sr)
        chunk = audio[a:b]
        if len(chunk) < 1:
            continue
        kind = str(p.get("kind") or "line")
        loud = _integrated_lufs(chunk, sr)
        if loud is not None and kind != "laugh" and (e - s) >= MIN_PHRASE_LUFS_SEC:
            loudness_samples.append((loud, kind, chunk))

    target_lufs = (
        float(np.median([x[0] for x in loudness_samples]))
        if loudness_samples
        else -20.0
    )

    lead = int(PHRASE_LEAD_SEC * sr)
    tail = int(PHRASE_TAIL_SEC * sr)

    for p in phrases:
        take_id = str(p.get("takeId") or p.get("src") or "main")
        audio = takes.get(take_id)
        if audio is None:
            continue
        s = float(p["s"])
        e = float(p["e"])
        out_start = float(p["outStart"])
        out_end = float(p["outEnd"])
        a = int(s * sr)
        b = int(e * sr)
        chunk = audio[a:b].astype(np.float64)
        if len(chunk) < 1:
            continue
        kind = str(p.get("kind") or "line")
        g_db = _phrase_gain_db(chunk, target_lufs, kind, sr)
        chunk *= 10 ** (g_db / 20)

        place = int(out_start * sr) - lead
        total_len = lead + len(chunk) + tail
        seg = np.zeros(total_len, dtype=np.float64)
        seg[lead : lead + len(chunk)] = chunk
        if lead > 0:
            seg[:lead] *= _raised_cosine(lead, True)
        if tail > 0:
            seg[lead + len(chunk) :] *= _raised_cosine(tail, False)

        dst_start = max(0, place)
        src_start = max(0, -place)
        dst_end = min(len(master), place + total_len)
        src_end = src_start + (dst_end - dst_start)
        if dst_end > dst_start:
            master[dst_start:dst_end] += seg[src_start:src_end]

    report.stage4 = True
    cuts = cut_times or []
    master, whoosh_n = add_whooshes(master, cuts, whoosh_enabled, sr)
    report.stage5 = whoosh_enabled and whoosh_n > 0
    report.whoosh_count = whoosh_n
    end_fade = int(VOICE_MASTER_END_FADE_SEC * sr)
    if end_fade > 0 and len(master) > end_fade:
        master[-end_fade:] *= _raised_cosine(end_fade, False)
    report.duration_sec = len(master) / sr
    peak = np.max(np.abs(master)) + 1e-12
    if peak > 1.0:
        master /= peak
        report.notes.append("peak normalized after assembly")
    return master, report


def assemble_from_payload(payload: dict[str, Any], work: Path) -> tuple[Path, dict[str, Any]]:
    from house_audio_dsp import read_wav_float32  # noqa: F401

    takes_in = payload.get("takes") or []
    takes: dict[str, np.ndarray] = {}
    for row in takes_in:
        take_id = str(row.get("takeId") or "main")
        path = row.get("wavPath")
        if path:
            takes[take_id] = read_wav_float32(Path(path))
        elif row.get("wavB64"):
            import base64
            import tempfile

            raw = base64.b64decode(row["wavB64"])
            tmp = work / f"{take_id}_in.wav"
            tmp.write_bytes(raw)
            takes[take_id] = read_wav_float32(tmp)

    phrases = payload.get("phrases") or []
    duration = float(payload.get("durationSec") or 0)
    whoosh = bool(payload.get("whooshEnabled", True))
    cuts = [float(x) for x in (payload.get("cutTimes") or [])]
    q_raw = payload.get("quietStretches") or []
    stretches = [(float(a), float(b)) for a, b in q_raw]

    master, report = assemble_house_voice_master(
        takes,
        phrases,
        duration,
        quiet_stretches=stretches or None,
        whoosh_enabled=whoosh,
        cut_times=cuts,
    )
    out = work / "house_voice_master.wav"
    write_wav_float32(out, master)
    return out, report.to_dict()