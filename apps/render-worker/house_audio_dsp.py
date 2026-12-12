"""
House reel voice stages 2–3 (reference docs/reel-house-reference.md §8.2–8.3).
Runs on Modal with scipy + pyloudnorm; keep behavior aligned with render-core constants.
"""
from __future__ import annotations

import json
import subprocess
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np
from scipy import signal
from scipy.io import wavfile
from scipy.ndimage import minimum_filter1d

SAMPLE_RATE = 48_000
FFT_SIZE = 4096
FIR_TAPS = 4097

THIRD_OCTAVE_HZ = np.array(
    [
        100,
        125,
        160,
        200,
        250,
        315,
        400,
        500,
        630,
        800,
        1000,
        1250,
        1600,
        2000,
        2500,
        3150,
        4000,
        5000,
        6300,
        8000,
        10000,
    ],
    dtype=np.float64,
)

STAGE3_TARGET_LUFS = -20.0
STAGE3_COMPRESSOR_AF = (
    "acompressor=threshold=0.1:ratio=1.8:attack=12:release=180:knee=6:makeup=1"
)


@dataclass
class Stage23Report:
    take_id: str
    stage1: bool = True
    stage2: bool = False
    stage3: bool = False
    outro_band_error_db: float | None = None
    notes: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "takeId": self.take_id,
            "stage1": self.stage1,
            "stage2": self.stage2,
            "stage3": self.stage3,
            "outroBandErrorDb": self.outro_band_error_db,
            "notes": self.notes,
        }


def read_wav_float32(path: Path) -> np.ndarray:
    sr, data = wavfile.read(path)
    if sr != SAMPLE_RATE:
        raise ValueError(f"expected {SAMPLE_RATE} Hz, got {sr}")
    if data.ndim > 1:
        data = data[:, 0]
    audio = np.asarray(data, dtype=np.float64)
    if np.issubdtype(data.dtype, np.integer):
        audio = audio / np.iinfo(data.dtype).max
    return np.nan_to_num(audio, nan=0.0, posinf=0.0, neginf=0.0)


def write_wav_float32(path: Path, audio: np.ndarray) -> None:
    clipped = np.clip(audio, -1.0, 1.0).astype(np.float32)
    wavfile.write(path, SAMPLE_RATE, clipped)


def _frame_rms(x: np.ndarray, frame_len: int, hop: int) -> np.ndarray:
    n = 1 + max(0, (len(x) - frame_len) // hop)
    rms = np.zeros(n, dtype=np.float64)
    for i in range(n):
        start = i * hop
        chunk = x[start : start + frame_len]
        rms[i] = np.sqrt(np.mean(chunk * chunk) + 1e-20)
    return rms


def speech_mask(audio: np.ndarray, sr: int = SAMPLE_RATE) -> np.ndarray:
    frame_len = int(0.02 * sr)
    hop = int(0.01 * sr)
    rms = _frame_rms(audio, frame_len, hop)
    floor = np.percentile(rms, 8)
    threshold = floor * (10 ** (20 / 20))
    speech_frames = rms > threshold
    mask = np.zeros(len(audio), dtype=bool)
    for i, voiced in enumerate(speech_frames):
        if not voiced:
            continue
        s = i * hop
        e = min(len(audio), s + frame_len)
        mask[s:e] = True
    return mask


def _hann_fft_band_power(
    audio: np.ndarray, mask: np.ndarray, sr: int
) -> np.ndarray:
    hop = FFT_SIZE // 2
    win = np.hanning(FFT_SIZE)
    band_power = np.zeros(len(THIRD_OCTAVE_HZ), dtype=np.float64)
    counts = np.zeros(len(THIRD_OCTAVE_HZ), dtype=np.float64)
    freqs = np.fft.rfftfreq(FFT_SIZE, 1 / sr)

    for start in range(0, len(audio) - FFT_SIZE, hop):
        chunk = audio[start : start + FFT_SIZE]
        if not mask[start : start + FFT_SIZE].mean() > 0.35:
            continue
        spec = np.fft.rfft(chunk * win)
        mag2 = (np.abs(spec) ** 2) + 1e-20
        for bi, fc in enumerate(THIRD_OCTAVE_HZ):
            f_lo = fc / np.sqrt(2)
            f_hi = fc * np.sqrt(2)
            idx = (freqs >= f_lo) & (freqs < f_hi)
            if not np.any(idx):
                continue
            band_power[bi] += float(np.mean(mag2[idx]))
            counts[bi] += 1.0

    counts = np.maximum(counts, 1.0)
    return band_power / counts


def ltas_third_octave_db(
    audio: np.ndarray, mask: np.ndarray | None = None, sr: int = SAMPLE_RATE
) -> np.ndarray:
    if mask is None:
        mask = speech_mask(audio, sr)
    power = _hann_fft_band_power(audio, mask, sr)
    return 10 * np.log10(power + 1e-20)


def _interp_gain_db(freqs_hz: np.ndarray, curve_hz: np.ndarray, curve_db: np.ndarray) -> np.ndarray:
    log_f = np.log10(np.maximum(freqs_hz, 1.0))
    log_c = np.log10(np.maximum(curve_hz, 1.0))
    return np.interp(log_f, log_c, curve_db, left=curve_db[0], right=curve_db[-1])


def apply_linear_phase_eq(
    audio: np.ndarray, freqs_hz: np.ndarray, gain_db: np.ndarray, sr: int
) -> np.ndarray:
    nyq = sr / 2
    f_norm = np.linspace(0, nyq, 512)
    g = _interp_gain_db(f_norm, freqs_hz, gain_db)
    g[0] = 0.0
    g_lin = 10 ** (g / 20)
    taps = signal.firwin2(FIR_TAPS, f_norm / nyq, g_lin)
    out = signal.fftconvolve(audio, taps, mode="full")
    delay = (len(taps) - 1) // 2
    return out[delay : delay + len(audio)]


def _room_cut_db(freqs: np.ndarray, depth_db: float, center_hz: float = 300.0, width_oct: float = 0.8) -> np.ndarray:
    log2_f = np.log2(np.maximum(freqs, 1.0) / center_hz)
    return depth_db * np.exp(-0.5 * (log2_f / width_oct) ** 2)


def _main_air_rolloff_db(freqs: np.ndarray) -> np.ndarray:
    out = np.zeros_like(freqs)
    out[freqs >= 8000] = -6.0
    mask = (freqs >= 6300) & (freqs < 8000)
    t = (np.log2(freqs[mask]) - np.log2(6300)) / (np.log2(8000) - np.log2(6300))
    out[mask] = -2.0 * t
    return out


def stage2_main(audio: np.ndarray, sr: int = SAMPLE_RATE) -> np.ndarray:
    freqs = THIRD_OCTAVE_HZ
    gain_db = _room_cut_db(freqs, -2.5) + _main_air_rolloff_db(freqs)
    return apply_linear_phase_eq(audio, freqs, gain_db, sr)


def _band_rms_error_db(a_db: np.ndarray, b_db: np.ndarray, i0: int, i1: int) -> float:
    sl = slice(i0, i1 + 1)
    return float(np.sqrt(np.mean((a_db[sl] - b_db[sl]) ** 2)))


def stage2_outro(
    audio: np.ndarray, main_ltas_db: np.ndarray, sr: int = SAMPLE_RATE
) -> tuple[np.ndarray, float]:
    freqs = THIRD_OCTAVE_HZ
    gain_db = _room_cut_db(freqs, -1.5)
    x = apply_linear_phase_eq(audio, freqs, gain_db, sr)
    mask = speech_mask(x, sr)
    outro_ltas = ltas_third_octave_db(x, mask, sr)

    i0, i1 = 1, 17
    main_norm = main_ltas_db[i0 : i1 + 1] - np.mean(main_ltas_db[i0 : i1 + 1])
    error_before = _band_rms_error_db(outro_ltas, main_ltas_db, i0, i1)

    for _ in range(3):
        outro_slice = outro_ltas[i0 : i1 + 1] - np.mean(outro_ltas[i0 : i1 + 1])
        deviation = outro_slice - main_norm
        correction = np.clip(-deviation, -4, 6)
        full_corr = np.zeros(len(freqs))
        full_corr[i0 : i1 + 1] = correction
        hi = freqs >= 6300
        full_corr[hi] = np.clip(full_corr[hi], -4, 4)
        very_hi = freqs >= 8000
        full_corr[very_hi] = np.clip(full_corr[very_hi], -3, 2)
        log_idx = np.arange(len(freqs))
        smooth = np.zeros_like(full_corr)
        for i in range(len(freqs)):
            weights = np.exp(-0.5 * ((log_idx - i) / 0.7) ** 2)
            weights /= weights.sum()
            smooth[i] = np.sum(full_corr * weights)
        smooth *= 0.9
        x = apply_linear_phase_eq(x, freqs, smooth, sr)
        mask = speech_mask(x, sr)
        outro_ltas = ltas_third_octave_db(x, mask, sr)

    error_after = _band_rms_error_db(outro_ltas, main_ltas_db, i0, i1)
    return x, error_after if error_after < error_before else error_before


def _envelope(x: np.ndarray, sr: int, ms: float) -> np.ndarray:
    win = max(1, int(sr * ms / 1000))
    kernel = np.ones(win) / win
    return np.sqrt(np.convolve(x * x, kernel, mode="same") + 1e-20)


def deess(audio: np.ndarray, sr: int = SAMPLE_RATE) -> np.ndarray:
    sos_sib = signal.butter(4, [5000, 9500], btype="band", fs=sr, output="sos")
    sos_ref = signal.butter(2, [150, 3500], btype="band", fs=sr, output="sos")
    sib = signal.sosfiltfilt(sos_sib, audio)
    ref = signal.sosfiltfilt(sos_ref, audio)
    env_s = _envelope(sib, sr, 4)
    env_r = _envelope(ref, sr, 4)
    floor = np.percentile(env_r, 8)
    voiced = env_r > floor * (10 ** (14 / 20))
    ratio = env_s / (env_r + 1e-12)
    if np.any(voiced):
        threshold = np.percentile(ratio[voiced], 88)
    else:
        return audio
    gain = np.ones_like(audio)
    over = voiced & (ratio > threshold)
    if not np.any(over):
        return audio
    excess_db = 20 * np.log10(ratio[over] / threshold + 1e-12)
    gr_db = np.clip(excess_db, 0, 6)
    gain_vals = 10 ** (-gr_db / 20)
    gain[over] = gain_vals
    spread = max(1, int(sr * 0.012))
    gain = minimum_filter1d(gain, size=spread)
    sos_lp = signal.butter(2, 60, btype="low", fs=sr, output="sos")
    gain = signal.sosfiltfilt(sos_lp, gain)
    return audio * gain


def loudness_normalize_lufs(audio: np.ndarray, sr: int, target: float = STAGE3_TARGET_LUFS) -> np.ndarray:
    import pyloudnorm as pyln

    meter = pyln.Meter(sr)
    loudness = meter.integrated_loudness(audio)
    if not np.isfinite(loudness):
        return audio
    return pyln.normalize.loudness(audio, loudness, target)


def stage3_ffmpeg_compress(in_wav: Path, out_wav: Path) -> None:
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(in_wav),
            "-af",
            STAGE3_COMPRESSOR_AF,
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


def stage3_pipeline(audio: np.ndarray, work: Path, take_id: str) -> np.ndarray:
    x = deess(audio, SAMPLE_RATE)
    x = loudness_normalize_lufs(x, SAMPLE_RATE, STAGE3_TARGET_LUFS)
    tmp_in = work / f"{take_id}_pre_comp.wav"
    tmp_out = work / f"{take_id}_post_comp.wav"
    write_wav_float32(tmp_in, x)
    stage3_ffmpeg_compress(tmp_in, tmp_out)
    return read_wav_float32(tmp_out)


def process_take_stage23(
    audio: np.ndarray,
    take_id: str,
    work: Path,
    main_ltas_db: np.ndarray | None = None,
) -> tuple[np.ndarray, Stage23Report]:
    report = Stage23Report(take_id=take_id)
    variant = "outro" if take_id == "outro" else "main"
    if variant == "main":
        x = stage2_main(audio, SAMPLE_RATE)
        report.stage2 = True
    else:
        if main_ltas_db is None:
            freqs = THIRD_OCTAVE_HZ
            gain_db = _room_cut_db(freqs, -1.5)
            x = apply_linear_phase_eq(audio, freqs, gain_db, SAMPLE_RATE)
            report.notes.append("outro stage2 without main LTAS; room cut only")
        else:
            x, err = stage2_outro(audio, main_ltas_db, SAMPLE_RATE)
            report.outro_band_error_db = round(err, 2)
        report.stage2 = True
    x = stage3_pipeline(x, work, take_id)
    report.stage3 = True
    return x, report


def process_takes_stage23(
    takes: list[dict[str, str]], work: Path
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """takes: [{takeId, wavPath}] after stage 1. Returns processed paths + reports."""
    by_id = {t["takeId"]: Path(t["wavPath"]) for t in takes}
    reports: list[dict[str, Any]] = []
    outputs: list[dict[str, Any]] = []

    main_ltas: np.ndarray | None = None
    main_after_s2: np.ndarray | None = None
    if "main" in by_id:
        main_audio = read_wav_float32(by_id["main"])
        main_after_s2 = stage2_main(main_audio)
        main_ltas = ltas_third_octave_db(main_after_s2, speech_mask(main_after_s2))

    order = [tid for tid in ("main", "outro") if tid in by_id] + [
        tid for tid in sorted(by_id.keys()) if tid not in ("main", "outro")
    ]

    for take_id in order:
        path = by_id[take_id]
        if take_id == "main":
            assert main_after_s2 is not None
            x = stage3_pipeline(main_after_s2, work, take_id)
            report = Stage23Report(take_id=take_id, stage2=True, stage3=True)
        else:
            audio = read_wav_float32(path)
            x, report = process_take_stage23(
                audio, take_id, work, main_ltas_db=main_ltas
            )
        out_path = work / f"{take_id}_st23.wav"
        write_wav_float32(out_path, x)
        outputs.append({"takeId": take_id, "wavPath": str(out_path)})
        reports.append(report.to_dict())

    return outputs, reports


def report_json(reports: list[dict[str, Any]]) -> str:
    return json.dumps({"reports": reports}, indent=2)