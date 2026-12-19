"""Quiet stretch detection for afftdn noise profiling (reference §6 gaps / §8.1)."""
from __future__ import annotations

import numpy as np
from scipy.io import wavfile


def _frame_rms(x: np.ndarray, frame_len: int, hop: int) -> np.ndarray:
    n = 1 + max(0, (len(x) - frame_len) // hop)
    rms = np.zeros(n, dtype=np.float64)
    for i in range(n):
        start = i * hop
        chunk = x[start : start + frame_len]
        rms[i] = np.sqrt(np.mean(chunk * chunk) + 1e-20)
    return rms


def _speech_regions(samples: np.ndarray, sr: int) -> list[tuple[float, float]]:
    frame_len = int(0.02 * sr)
    hop = int(0.01 * sr)
    rms = _frame_rms(samples, frame_len, hop)
    floordb = np.percentile(20 * np.log10(np.maximum(rms, 1e-12)), 8)
    threshold = floordb + 20.0
    regions: list[tuple[float, float]] = []
    i = 0
    while i < len(rms):
        if 20 * np.log10(max(rms[i], 1e-12)) < threshold:
            i += 1
            continue
        start_t = i * hop / sr
        j = i
        while j < len(rms) and 20 * np.log10(max(rms[j], 1e-12)) >= threshold:
            j += 1
        end_t = (j * hop + frame_len) / sr
        if end_t - start_t >= 0.06:
            regions.append((start_t, end_t))
        i = j
    if not regions:
        return []
    merged = [regions[0]]
    for start_t, end_t in regions[1:]:
        prev_s, prev_e = merged[-1]
        if start_t - prev_e < 0.08:
            merged[-1] = (prev_s, max(prev_e, end_t))
        else:
            merged.append((start_t, end_t))
    return merged


def detect_quiet_stretches(
    samples: np.ndarray,
    sr: int,
    *,
    min_duration_sec: float = 0.15,
    max_stretches: int = 6,
) -> list[tuple[float, float]]:
    duration = len(samples) / sr if sr else 0.0
    if duration < min_duration_sec:
        return []
    speech = _speech_regions(samples, sr)
    gaps: list[tuple[float, float]] = []
    cursor = 0.0
    for start_t, end_t in speech:
        if start_t - cursor >= min_duration_sec:
            gaps.append((cursor, start_t))
        cursor = max(cursor, end_t)
    if duration - cursor >= min_duration_sec:
        gaps.append((cursor, duration))

    frame_len = int(0.02 * sr)
    hop = int(0.01 * sr)
    rms = _frame_rms(samples, frame_len, hop)
    floor = float(np.percentile(rms, 10)) if len(rms) else 0.0
    ceiling = floor * (10 ** (9 / 20))

    refined: list[tuple[float, float]] = []
    for gap_s, gap_e in gaps:
        start_i = int(gap_s * sr / hop)
        end_i = min(len(rms), int(gap_e * sr / hop) + 1)
        run_start: float | None = None
        for fi in range(start_i, end_i):
            t = fi * hop / sr
            if rms[fi] <= ceiling:
                if run_start is None:
                    run_start = t
            elif run_start is not None:
                if t - run_start >= min_duration_sec:
                    refined.append((round(run_start, 2), round(t, 2)))
                run_start = None
        if run_start is not None and gap_e - run_start >= min_duration_sec:
            refined.append((round(run_start, 2), round(gap_e, 2)))

    refined.sort(key=lambda w: w[1] - w[0], reverse=True)
    return refined[:max_stretches]


def pick_stage1_noise_window(
    stretches: list[tuple[float, float]], variant: str
) -> tuple[float, float] | None:
    if not stretches:
        return None
    min_len = 0.2 if variant == "outro" else 0.25
    pool = [w for w in stretches if w[1] - w[0] >= min_len] or stretches
    early_limit = 8.0 if variant == "outro" else 30.0
    early = [w for w in pool if w[0] < early_limit] or pool
    early.sort(key=lambda w: w[1] - w[0], reverse=True)
    return early[0]


def load_wav_mono_float(path) -> tuple[np.ndarray, int]:
    sr, data = wavfile.read(path)
    if data.ndim > 1:
        data = data[:, 0]
    audio = np.asarray(data, dtype=np.float64)
    if np.issubdtype(data.dtype, np.integer):
        audio = audio / np.iinfo(data.dtype).max
    return np.nan_to_num(audio, nan=0.0), int(sr)