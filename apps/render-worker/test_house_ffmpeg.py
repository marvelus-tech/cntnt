"""Unit tests for voice stage-1 ffmpeg fallback."""
from __future__ import annotations

import shutil
import subprocess
import unittest
from pathlib import Path
from unittest import mock

from house_ffmpeg import FfmpegFailedError, basic_voice_preprocess_af, run_stage1_extract_with_fallback

_HAS_FFMPEG = bool(shutil.which("ffmpeg"))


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


@unittest.skipUnless(_HAS_FFMPEG, "ffmpeg not on PATH")
class TestHouseFfmpegMp3Integration(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        import tempfile

        cls._tmp = tempfile.TemporaryDirectory()
        cls.mp3 = Path(cls._tmp.name) / "tone.mp3"
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-f",
                "lavfi",
                "-i",
                "sine=frequency=440:duration=0.25",
                "-c:a",
                "libmp3lame",
                str(cls.mp3),
            ],
            check=True,
            capture_output=True,
        )

    @classmethod
    def tearDownClass(cls) -> None:
        cls._tmp.cleanup()

    def _assert_wav(self, path: Path) -> None:
        self.assertTrue(path.is_file() and path.stat().st_size > 44)
        proc = subprocess.run(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_entries",
                "stream=codec_name,sample_rate,channels",
                "-of",
                "csv=p=0",
                str(path),
            ],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertIn("48000", proc.stdout)

    def test_mp3_to_wav_primary_f32_chain(self) -> None:
        import tempfile

        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "main_48k.wav"
            meta = run_stage1_extract_with_fallback(
                self.mp3,
                out,
                "main",
                None,
                pcm_s16le=False,
            )
            self.assertFalse(meta.get("stage1Fallback"))
            self._assert_wav(out)

    def test_mp3_to_wav_fallback_after_bad_stage1(self) -> None:
        import tempfile

        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "main_48k.wav"
            meta = run_stage1_extract_with_fallback(
                self.mp3,
                out,
                "main",
                "volume=8dB,arnndn=m=/no/such/bd.rnnn:mix=0.8",
                pcm_s16le=False,
            )
            self.assertTrue(meta.get("stage1Fallback"))
            self._assert_wav(out)

    def test_mp3_to_wav_pcm_s16le_modal_plain_path(self) -> None:
        import tempfile

        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "plain_48k.wav"
            meta = run_stage1_extract_with_fallback(
                self.mp3,
                out,
                "main",
                "volume=8dB,highpass=f=80:poles=2",
                pcm_s16le=True,
            )
            self.assertTrue(meta.get("stage1"))
            self._assert_wav(out)


if __name__ == "__main__":
    unittest.main()