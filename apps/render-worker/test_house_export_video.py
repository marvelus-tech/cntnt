"""Smoke: house export video segment from lavfi source (no blob)."""
from __future__ import annotations

import subprocess
import unittest
from pathlib import Path

from house_export_video import render_shot_segment


class HouseExportVideoSmoke(unittest.TestCase):
    def test_render_shot_segment_portrait_mp4(self) -> None:
        work = Path("/tmp/house_export_smoke")
        work.mkdir(parents=True, exist_ok=True)
        src = work / "src_color.mp4"
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-f",
                "lavfi",
                "-i",
                "color=c=red:s=640x480:d=2:r=30",
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
                str(src),
            ],
            check=True,
            capture_output=True,
        )
        out = work / "shot.mp4"
        render_shot_segment(
            {"t0": 0, "t1": 1, "type": "vid", "clip": "C1"},
            None,
            {"C1": src},
            {"contrast": 1.08, "saturation": 1.1, "gamma": 0.97},
            out,
            crf=28,
            preset="ultrafast",
        )
        self.assertTrue(out.is_file())
        probe = subprocess.run(
            [
                "ffprobe",
                "-v",
                "error",
                "-select_streams",
                "v:0",
                "-show_entries",
                "stream=width,height,codec_name",
                "-of",
                "json",
                str(out),
            ],
            capture_output=True,
            text=True,
            check=True,
        )
        import json

        stream = json.loads(probe.stdout)["streams"][0]
        self.assertEqual(stream["width"], 1080)
        self.assertEqual(stream["height"], 1920)
        self.assertEqual(stream["codec_name"], "h264")


if __name__ == "__main__":
    unittest.main()