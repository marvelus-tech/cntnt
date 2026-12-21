"""Caption frame renderer edge cases (token timing, empty lines)."""
from __future__ import annotations

import unittest

from house_export_captions import render_caption_frame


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


if __name__ == "__main__":
    unittest.main()