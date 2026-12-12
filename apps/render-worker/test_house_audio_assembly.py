import tempfile
import unittest
from pathlib import Path

import numpy as np

from house_audio_assembly import assemble_house_voice_master
from house_audio_dsp import SAMPLE_RATE, write_wav_float32


class HouseAudioAssemblyTests(unittest.TestCase):
    def test_assemble_phrases_and_optional_whoosh(self) -> None:
        sr = SAMPLE_RATE
        t = np.arange(sr * 4) / sr
        main = 0.03 * np.sin(2 * np.pi * 220 * t)
        takes = {"main": main}
        phrases = [
            {
                "takeId": "main",
                "s": 0.5,
                "e": 1.2,
                "outStart": 0.0,
                "outEnd": 0.7,
                "kind": "line",
            },
            {
                "takeId": "main",
                "s": 1.5,
                "e": 2.4,
                "outStart": 0.85,
                "outEnd": 1.75,
                "kind": "line",
            },
        ]
        master, report = assemble_house_voice_master(
            takes,
            phrases,
            duration_sec=2.5,
            quiet_stretches=[(0.1, 0.4)],
            whoosh_enabled=True,
            cut_times=[0.7],
            sr=sr,
        )
        self.assertTrue(report.stage4)
        self.assertGreater(len(master), sr)
        self.assertGreater(report.whoosh_count, 0)

    def test_whoosh_disabled(self) -> None:
        sr = SAMPLE_RATE
        x = np.zeros(sr * 2, dtype=np.float64)
        x[sr : sr * 2] = 0.02
        phrases = [
            {
                "takeId": "main",
                "s": 0.0,
                "e": 0.5,
                "outStart": 0.0,
                "outEnd": 0.5,
                "kind": "laugh",
            },
        ]
        _, report = assemble_house_voice_master(
            {"main": x},
            phrases,
            1.0,
            whoosh_enabled=False,
            cut_times=[0.5],
            sr=sr,
        )
        self.assertEqual(report.whoosh_count, 0)

    def test_round_trip_wav_write(self) -> None:
        sr = SAMPLE_RATE
        t = np.arange(sr) / sr
        wav = 0.02 * np.sin(2 * np.pi * 440 * t)
        with tempfile.TemporaryDirectory() as td:
            path = Path(td) / "t.wav"
            write_wav_float32(path, wav)
            self.assertTrue(path.stat().st_size > 1000)


if __name__ == "__main__":
    unittest.main()