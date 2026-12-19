"""Unit tests for extract_audio_48k_impl timing fields (no Modal runtime)."""
from __future__ import annotations

import base64
import json
import subprocess
import unittest
from pathlib import Path
from unittest import mock

import modal_app


class TestModalExtractTiming(unittest.TestCase):
    def test_ready_response_includes_timing_and_runner(self) -> None:
        # Stub ffmpeg — exercise timing fields without Modal runtime.
        wav_stub = b"RIFF" + b"\x00" * 40

        def fake_run(cmd, check=True):  # noqa: ANN001
            out = Path(cmd[-1])
            out.write_bytes(wav_stub)

        with mock.patch.object(subprocess, "run", side_effect=fake_run):
            with mock.patch.dict("os.environ", {}, clear=False):
                out = modal_app.extract_audio_48k_impl(
                    "job_test",
                    base64.b64encode(b"fake").decode("ascii"),
                    "voice.webm",
                    take_id="main",
                    runner="web",
                )

        self.assertEqual(out["status"], "ready")
        self.assertEqual(out["extractRunner"], "web")
        self.assertIn("timingMs", out)
        timing = out["timingMs"]
        for key in ("input", "ffmpeg", "encodeB64", "total"):
            self.assertIn(key, timing)
            self.assertGreaterEqual(timing[key], 0)
        self.assertGreaterEqual(timing["total"], timing["ffmpeg"])

    def test_log_extract_timing_is_json_line(self) -> None:
        payload = {"event": "cntnt_extract_audio_timing", "jobId": "x", "timingMs": {"total": 1}}
        with mock.patch("builtins.print") as printed:
            modal_app._log_extract_timing(payload)
        line = printed.call_args[0][0]
        parsed = json.loads(line)
        self.assertEqual(parsed["event"], "cntnt_extract_audio_timing")


if __name__ == "__main__":
    unittest.main()