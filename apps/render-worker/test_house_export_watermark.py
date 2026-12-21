"""Watermark helper smoke test (no ffmpeg run in CI unless available)."""
from __future__ import annotations

import shutil
import unittest

from house_export_watermark import apply_r33l_watermark


class HouseExportWatermarkTest(unittest.TestCase):
    def test_module_imports(self) -> None:
        self.assertTrue(callable(apply_r33l_watermark))

    def test_ffmpeg_available(self) -> None:
        if not shutil.which("ffmpeg"):
            self.skipTest("ffmpeg not installed")
        self.assertTrue(True)


if __name__ == "__main__":
    unittest.main()