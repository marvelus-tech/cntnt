"""Unit smoke for export QA helpers."""
from __future__ import annotations

import json
import subprocess
import unittest
from pathlib import Path

from house_export_qa import evaluate_video_spec, frame_variance


class HouseExportQaTest(unittest.TestCase):
    def test_video_spec_accepts_portrait_h264(self) -> None:
        probe = {
            "streams": [
                {
                    "codec_type": "video",
                    "codec_name": "h264",
                    "profile": "High",
                    "width": 1080,
                    "height": 1920,
                    "pix_fmt": "yuv420p",
                    "r_frame_rate": "30/1",
                },
                {
                    "codec_type": "audio",
                    "codec_name": "aac",
                    "sample_rate": "48000",
                },
            ]
        }
        ok, failures = evaluate_video_spec(probe)
        self.assertTrue(ok, failures)

    def test_frame_variance_on_testsrc(self) -> None:
        work = Path("/tmp/house_export_qa_var")
        work.mkdir(parents=True, exist_ok=True)
        mp4 = work / "sample.mp4"
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-f",
                "lavfi",
                "-i",
                "testsrc2=size=320x240:rate=30",
                "-t",
                "1",
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
                str(mp4),
            ],
            check=True,
            capture_output=True,
        )
        var, failures = frame_variance(mp4, 0.2)
        self.assertGreater(var, 8.0)
        self.assertEqual(failures, [])


if __name__ == "__main__":
    unittest.main()