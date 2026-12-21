"""Unit tests for voice stage-1 ffmpeg fallback."""
from __future__ import annotations

import unittest
from pathlib import Path
from unittest import mock

from house_ffmpeg import FfmpegFailedError, basic_voice_preprocess_af, run_stage1_extract_with_fallback


class TestHouseFfmpegFallback(unittest.TestCase):
    def test_basic_chain_omits_rnnoise(self) -> None:
        self.assertIn("highpass", basic_voice_preprocess_af("main"))
        self.assertNotIn("arnndn", basic_voice_preprocess_af("main"))
        self.assertIn("10dB", basic_voice_preprocess_af("outro"))

    def test_falls_back_when_stage1_fails(self) -> None:
        import tempfile

        calls: list[list[str]] = []

        with tempfile.TemporaryDirectory() as tmp:
            inp = Path(tmp) / "in.wav"
            out = Path(tmp) / "out.wav"
            inp.write_bytes(b"RIFF")

            def fake_run(cmd, check=True):  # noqa: ANN001
                calls.append(list(cmd))
                if any("arnndn" in part for part in cmd):
                    raise FfmpegFailedError(cmd, 234, "No such filter: arnndn")
                Path(cmd[-1]).write_bytes(b"RIFF")

            with mock.patch("house_ffmpeg.run_ffmpeg", side_effect=fake_run):
                meta = run_stage1_extract_with_fallback(
                    inp,
                    out,
                    "main",
                    "volume=8dB,arnndn=m=/x/bd.rnnn:mix=0.8",
                )

        self.assertFalse(meta["stage1"])
        self.assertTrue(meta.get("stage1Fallback"))
        self.assertEqual(len(calls), 2)
        self.assertTrue(any("highpass" in " ".join(c) for c in calls))


if __name__ == "__main__":
    unittest.main()