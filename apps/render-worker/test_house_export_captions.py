"""Caption frame renderer edge cases (token timing, empty lines)."""
from __future__ import annotations

import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

from house_export_captions import pipe_overlay_video, render_caption_frame
from visual_look import ACCENT_IDS, STYLE_PACK_IDS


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

    def test_pack_accent_matrix_pixels_and_bounds(self) -> None:
        anchors = {
            "bold_clean": {"body": 1120, "hook": 320, "align": "center"},
            "editorial": {"body": 1260, "hook": 1260, "align": "left"},
            "indie_film": {"body": 1150, "hook": 1150, "align": "center"},
            "tech": {"body": 940, "hook": 420, "align": "center"},
        }
        for pack in STYLE_PACK_IDS:
            for accent in ACCENT_IDS:
                visual = {
                    "stylePack": pack,
                    "colorGrade": "natural",
                    "accentColor": accent,
                }
                img = render_caption_frame(
                    [_line("body", "Ship the cut")],
                    None,
                    {},
                    0.4,
                    visual,
                )
                self.assertEqual(img.size, (1080, 1920))
                box = img.getchannel("A").getbbox()
                self.assertIsNotNone(box, f"{pack}/{accent} drew nothing")
                assert box is not None
                self.assertGreaterEqual(box[0], 0)
                self.assertGreaterEqual(box[1], 0)
                self.assertLessEqual(box[2], 1080)
                self.assertLessEqual(box[3], 1920)
                self._assert_anchor(img, box, pack, "body", anchors[pack])
                if accent == "ink" and pack != "tech":
                    self.assertGreater(
                        _count_near(img, (247, 243, 233)),
                        8,
                        f"{pack} ink guard missing",
                    )
                if pack == "indie_film":
                    self.assertGreater(_count_near(img, (14, 14, 14), tol=8), 4)
                if pack == "tech":
                    self.assertGreater(_count_near(img, (16, 18, 20), tol=6), 20)

        hook = render_caption_frame(
            [_line("hook", "fn")],
            {"start": 9, "hold": 1},
            {"name": "R33L", "handle": "@r33l"},
            0.4,
            {"stylePack": "tech", "colorGrade": "moody_tungsten", "accentColor": "amber"},
        )
        hook_box = hook.getchannel("A").getbbox()
        assert hook_box is not None
        self.assertLess(hook_box[0], 120)
        self.assertGreater(hook_box[1], 360)
        self.assertLess(hook_box[1], 520)
        self.assertGreater(_count_near(hook, (242, 201, 76), tol=12), 0)

        end = render_caption_frame(
            [],
            {"start": 1, "hold": 2},
            {"name": "R33L", "handle": "@r33l"},
            1.3,
            {"stylePack": "bold_clean", "accentColor": "lime"},
        )
        self.assertGreater(_count_near(end, (200, 245, 90), tol=14), 0)

        editorial = render_caption_frame(
            [_line("body", "A " * 30)],
            None,
            {},
            0.4,
            {"stylePack": "editorial", "accentColor": "blush"},
        )
        ed_box = editorial.getchannel("A").getbbox()
        assert ed_box is not None
        self.assertGreaterEqual(ed_box[0], 60)
        self.assertLessEqual(ed_box[2], 76 + 760 + 24)

    def _assert_anchor(self, img, box, pack: str, role: str, spec: dict) -> None:
        y = spec["hook"] if role == "hook" else spec["body"]
        self.assertGreater(box[1], y - 80, pack)
        self.assertLess(box[3], y + 420, pack)
        if spec["align"] == "center" and pack != "editorial":
            mid = (box[0] + box[2]) / 2
            self.assertAlmostEqual(mid, 540, delta=140, msg=pack)
        if pack == "editorial":
            self.assertLess(box[0], 100)


def _line(role: str, text: str) -> dict:
    return {
        "t0": 0.0,
        "t1": 2.0,
        "role": role,
        "lines": [
            [
                {"text": text, "at": 0.0, "size": 72, "kind": "B"},
                {"text": "now", "at": 0.0, "size": 72, "kind": "accent", "color": "accent"},
            ]
        ],
    }


def _count_near(img, rgb: tuple[int, int, int], tol: int = 16) -> int:
    count = 0
    for px in img.getdata():
        if px[3] < 30:
            continue
        if all(abs(int(px[i]) - rgb[i]) <= tol for i in range(3)):
            count += 1
    return count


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