"""Regression: ffprobe show_entries must not use invalid rotation section keys."""
from __future__ import annotations

import json
import subprocess
import unittest
from pathlib import Path

from ffprobe_entries import FFPROBE_FORMAT_SHOW_ENTRIES, FFPROBE_STREAM_SHOW_ENTRIES
from house_media_probe import probe_file, run_ffprobe_json


class HouseMediaProbeTest(unittest.TestCase):
    def test_show_entries_strings_do_not_reference_rotation_section(self) -> None:
        self.assertNotIn("rotation", FFPROBE_STREAM_SHOW_ENTRIES)
        self.assertNotIn("side_data", FFPROBE_STREAM_SHOW_ENTRIES)

    def test_run_ffprobe_json_on_lavfi_sample(self) -> None:
        work = Path("/tmp/house_media_probe_test")
        work.mkdir(parents=True, exist_ok=True)
        sample = work / "sample_av.mp4"
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-f",
                "lavfi",
                "-i",
                "testsrc=size=320x240:rate=30:duration=0.5",
                "-f",
                "lavfi",
                "-i",
                "sine=frequency=440:duration=0.5",
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
                "-c:a",
                "aac",
                "-shortest",
                str(sample),
            ],
            check=True,
            capture_output=True,
        )
        raw = run_ffprobe_json(sample)
        self.assertIn("streams", raw)
        self.assertIn("format", raw)
        self.assertTrue(float(raw["format"]["duration"]) > 0)

        summary = probe_file("broll/sample.mp4", sample)
        self.assertEqual(summary["probeSource"], "ffprobe")
        self.assertIsNotNone(summary.get("durationSec"))


if __name__ == "__main__":
    unittest.main()