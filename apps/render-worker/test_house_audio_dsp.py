import base64
import tempfile
import unittest
from pathlib import Path

import numpy as np

from house_audio_dsp import (
    STAGE3_COMPRESSOR_AF,
    THIRD_OCTAVE_HZ,
    deess,
    ltas_third_octave_db,
    process_takes_stage23,
    speech_mask,
    stage2_main,
    write_wav_float32,
)


class HouseAudioDspTests(unittest.TestCase):
    def test_speech_mask_on_tone_burst(self) -> None:
        sr = 48_000
        x = np.zeros(sr, dtype=np.float64)
        x[sr // 4 : sr // 2] = 0.2 * np.sin(
            2 * np.pi * 440 * np.arange(sr // 4) / sr
        )
        mask = speech_mask(x, sr)
        self.assertGreater(mask.mean(), 0.1)

    def test_stage2_main_reduces_energy_near_300hz(self) -> None:
        sr = 48_000
        t = np.arange(sr) / sr
        x = 0.1 * np.sin(2 * np.pi * 300 * t) + 0.05 * np.sin(2 * np.pi * 2000 * t)
        y = stage2_main(x, sr)
        self.assertLess(np.sqrt(np.mean(y**2)), np.sqrt(np.mean(x**2)))

    def test_process_takes_stage23_main_only(self) -> None:
        sr = 48_000
        t = np.arange(sr * 2) / sr
        x = 0.05 * np.sin(2 * np.pi * 440 * t)
        with tempfile.TemporaryDirectory() as td:
            work = Path(td)
            wav = work / "main_s1.wav"
            write_wav_float32(wav, x)
            outputs, reports = process_takes_stage23(
                [{"takeId": "main", "wavPath": str(wav)}], work
            )
            self.assertEqual(len(outputs), 1)
            self.assertTrue(reports[0]["stage2"])
            self.assertTrue(reports[0]["stage3"])

    def test_stage3_compressor_constant_matches_render_core(self) -> None:
        self.assertIn("acompressor", STAGE3_COMPRESSOR_AF)
        self.assertIn("ratio=1.8", STAGE3_COMPRESSOR_AF)

    def test_ltas_has_band_count(self) -> None:
        sr = 48_000
        t = np.arange(sr) / sr
        x = 0.1 * np.sin(2 * np.pi * 1000 * t)
        ltas = ltas_third_octave_db(x, speech_mask(x, sr), sr)
        self.assertEqual(len(ltas), len(THIRD_OCTAVE_HZ))


if __name__ == "__main__":
    unittest.main()