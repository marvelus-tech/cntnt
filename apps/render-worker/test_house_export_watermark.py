"""Watermark helper smoke test."""
from __future__ import annotations

import shutil
import unittest
from pathlib import Path
from unittest.mock import patch

from house_export_watermark import apply_r33l_watermark


class HouseExportWatermarkTest(unittest.TestCase):
    def test_module_imports(self) -> None:
        self.assertTrue(callable(apply_r33l_watermark))

    @patch("house_export_watermark.subprocess.run")
    def test_runs_ffmpeg_drawtext(self, mock_run) -> None:
        mock_run.return_value.returncode = 0
        apply_r33l_watermark(Path("/tmp/in.mp4"), Path("/tmp/out.mp4"))
        args = mock_run.call_args[0][0]
        self.assertEqual(args[0], "ffmpeg")
        self.assertIn("drawtext", args[args.index("-vf") + 1])

    def test_ffmpeg_available(self) -> None:
        if not shutil.which("ffmpeg"):
            self.skipTest("ffmpeg not installed")
        self.assertTrue(True)


if __name__ == "__main__":
    unittest.main()