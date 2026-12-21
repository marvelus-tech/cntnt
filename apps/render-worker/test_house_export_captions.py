"""Caption frame renderer edge cases (token timing, empty lines)."""
from __future__ import annotations

import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

from house_export_captions import pipe_overlay_video, render_caption_frame


class HouseExportCaptionsTest(unittest.TestCase):
    def test_frame_before_all_token_at_does_not_raise(self) -> None:
        captions = [
            {
                "t0": 1.0,
                "t1": 3.0,
                "y": 400,
                "lines": [
                    [
                        {"text": "late", "at": 1.5, "size": 120},
                        {"text": "word", "at": 2.0, "size": 160},
                    ],
                ],
            },
        ]
        t_sec = 0.85
        self.assertGreater(t_sec, captions[0]["t0"] - 0.35)
        img = render_caption_frame(captions, None, {"name": "n", "handle": "@h"}, t_sec)
        self.assertEqual(img.size, (1080, 1920))

    def test_empty_line_advances_line_spacing(self) -> None:
        captions = [
            {
                "t0": 0.0,
                "t1": 2.0,
                "y": 300,
                "lines": [
                    [],
                    [{"text": "hi", "at": 0.0, "size": 100}],
                ],
            },
        ]
        img = render_caption_frame(captions, None, {}, 0.5)
        self.assertEqual(img.size, (1080, 1920))


class PipeOverlayVideoTest(unittest.TestCase):
    @patch("house_export_captions.render_caption_frame")
    @patch("house_export_captions.subprocess.Popen")
    def test_broken_pipe_with_zero_exit_succeeds(self, mock_popen, mock_render) -> None:
        mock_render.return_value.tobytes.return_value = b"\x00" * 64
        mock_proc = MagicMock()
        mock_proc.stdin = MagicMock()
        mock_proc.stdin.write.side_effect = BrokenPipeError()
        mock_proc.wait.return_value = 0
        mock_popen.return_value = mock_proc

        out = Path("/tmp/pipe_overlay_ok.mp4")
        out.write_bytes(b"ok")
        base = Path("/tmp/pipe_overlay_base.mp4")
        base.write_bytes(b"base")

        pipe_overlay_video(
            base,
            [],
            None,
            {},
            duration_sec=10.0,
            out_mp4=out,
        )
        mock_proc.stdin.close.assert_called_once()

    @patch("house_export_captions.render_caption_frame")
    @patch("house_export_captions.subprocess.Popen")
    def test_encode_uses_limited_range_yuv420p(self, mock_popen, mock_render) -> None:
        mock_render.return_value.tobytes.return_value = b"\x00" * 64
        mock_proc = MagicMock()
        mock_proc.stdin = MagicMock()
        mock_proc.wait.return_value = 0
        mock_popen.return_value = mock_proc

        out = Path("/tmp/pipe_overlay_range.mp4")
        out.write_bytes(b"ok")
        base = Path("/tmp/pipe_overlay_range_base.mp4")
        base.write_bytes(b"base")

        pipe_overlay_video(
            base,
            [],
            None,
            {},
            duration_sec=0.1,
            out_mp4=out,
        )
        cmd = mock_popen.call_args[0][0]
        joined = " ".join(cmd)
        self.assertIn("out_range=tv", joined)
        self.assertIn("-color_range", cmd)
        self.assertIn("tv", cmd)

    @patch("house_export_captions.render_caption_frame")
    @patch("house_export_captions.subprocess.Popen")
    def test_nonzero_exit_includes_stderr_tail(self, mock_popen, mock_render) -> None:
        mock_render.return_value.tobytes.return_value = b"\x00" * 64

        def popen_factory(*_args, **kwargs):
            stderr = kwargs.get("stderr")
            if stderr is not None:
                stderr.write(b"ffmpeg: invalid input")
            mock_proc = MagicMock()
            mock_proc.stdin = MagicMock()
            mock_proc.wait.return_value = 1
            return mock_proc

        mock_popen.side_effect = popen_factory

        out = Path("/tmp/pipe_overlay_fail.mp4")
        base = Path("/tmp/pipe_overlay_base2.mp4")
        base.write_bytes(b"base")

        with self.assertRaises(RuntimeError) as ctx:
            pipe_overlay_video(
                base,
                [],
                None,
                {},
                duration_sec=0.1,
                out_mp4=out,
            )
        self.assertIn("invalid input", str(ctx.exception))
        self.assertIn("exit 1", str(ctx.exception))


if __name__ == "__main__":
    unittest.main()