import shutil
import tempfile
import unittest
from pathlib import Path

import numpy as np

from house_audio_dsp import SAMPLE_RATE, write_wav_float32
from house_audio_master import (
    ALIMITER_AF,
    build_two_pass_loudnorm_af,
    master_assembled_voice,
)


def _ffmpeg_available() -> bool:
    return shutil.which("ffmpeg") is not None


class HouseAudioMasterTests(unittest.TestCase):
    def test_build_two_pass_af_matches_render_core(self) -> None:
        measured = {
            "measured_I": "-20.0",
            "measured_TP": "-3.0",
            "measured_LRA": "5.0",
            "measured_thresh": "-30.0",
            "offset": "0.0",
        }
        af = build_two_pass_loudnorm_af(measured)
        self.assertIn("linear=true", af)
        self.assertIn(ALIMITER_AF, af)
        self.assertIn("measured_I=-20.0", af)

    @unittest.skipUnless(_ffmpeg_available(), "ffmpeg required")
    def test_master_assembled_voice_runs(self) -> None:
        sr = SAMPLE_RATE
        t = np.arange(sr * 2) / sr
        x = 0.05 * np.sin(2 * np.pi * 440 * t)
        with tempfile.TemporaryDirectory() as td:
            work = Path(td)
            raw = work / "raw.wav"
            out = work / "master.wav"
            write_wav_float32(raw, x)
            report = master_assembled_voice(raw, out)
            self.assertTrue(report.stage6)
            self.assertTrue(out.is_file())
            self.assertGreater(out.stat().st_size, 1000)


if __name__ == "__main__":
    unittest.main()