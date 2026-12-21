import unittest
from unittest.mock import patch

from house_export_watermark import apply_r33l_watermark


class TestHouseExportWatermark(unittest.TestCase):
    @patch("house_export_watermark.subprocess.run")
    def test_runs_ffmpeg_drawtext(self, mock_run) -> None:
        mock_run.return_value.returncode = 0
        apply_r33l_watermark(
            __import__("pathlib").Path("/tmp/in.mp4"),
            __import__("pathlib").Path("/tmp/out.mp4"),
        )
        args = mock_run.call_args[0][0]
        self.assertEqual(args[0], "ffmpeg")
        self.assertIn("drawtext", args[args.index("-vf") + 1])


if __name__ == "__main__":
    unittest.main()