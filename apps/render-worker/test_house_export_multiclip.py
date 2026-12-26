"""Multi-clip timeline: smooth CFR output and no mid-body black gaps."""
from __future__ import annotations

import json
import subprocess
import unittest
from pathlib import Path

from house_export_duration import resolve_house_recipe_duration_sec
from house_export_video import render_timeline_video

WORK = Path("/tmp/house_export_multiclip")
FPS = 30


def _make_hevc_clip(path: Path, hue_deg: int, duration: float = 3.0) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-f",
            "lavfi",
            "-i",
            f"testsrc=size=720x1280:rate=60:duration={duration}",
            "-vf",
            f"format=yuv420p,hue=h={hue_deg}",
            "-c:v",
            "libx265",
            "-tag:v",
            "hvc1",
            "-pix_fmt",
            "yuv420p",
            str(path),
        ],
        check=True,
        capture_output=True,
    )


def _frame_count(path: Path) -> int:
    probe = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-count_frames",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=nb_read_frames,duration",
            "-of",
            "json",
            str(path),
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    data = json.loads(probe.stdout)
    stream = data["streams"][0]
    frames = stream.get("nb_read_frames")
    if frames is not None:
        return int(frames)
    return int(round(float(stream["duration"]) * FPS))


def _max_black_run_sec(path: Path) -> float:
    proc = subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-i",
            str(path),
            "-vf",
            "blackdetect=d=0.08:pix_th=0.12",
            "-an",
            "-f",
            "null",
            "-",
        ],
        capture_output=True,
        text=True,
    )
    longest = 0.0
    for line in proc.stderr.splitlines():
        if "black_duration:" not in line:
            continue
        try:
            part = line.split("black_duration:")[1].split()[0]
            longest = max(longest, float(part))
        except (IndexError, ValueError):
            continue
    return longest


class HouseExportMulticlipTest(unittest.TestCase):
    def test_two_clip_vfr_timeline_duration_and_motion(self) -> None:
        WORK.mkdir(parents=True, exist_ok=True)
        clip_a = WORK / "clip_a.hevc.mp4"
        clip_b = WORK / "clip_b.hevc.mp4"
        _make_hevc_clip(clip_a, 20, 4.0)
        _make_hevc_clip(clip_b, 140, 4.0)

        phrases = [
            {
                "id": "p1",
                "src": "main",
                "s": 0,
                "e": 3,
                "gapAfter": 0.1,
                "text": "hook",
                "kind": "hook",
                "approved": True,
            },
            {
                "id": "p2",
                "src": "main",
                "s": 3.1,
                "e": 6,
                "gapAfter": 0.1,
                "text": "body",
                "kind": "line",
                "approved": True,
            },
        ]
        duration = resolve_house_recipe_duration_sec(phrases, 6.2)
        self.assertLess(duration, 10.0)

        house = {
            "sources": {
                "clips": [
                    {"id": "C1", "file": "clips/a.mp4"},
                    {"id": "C2", "file": "clips/b.mp4"},
                ],
                "voice": [{"id": "main", "file": "voice/v.mp3"}],
            },
            "phrases": phrases,
            "shots": [
                {
                    "t0": 0,
                    "t1": 3.1,
                    "type": "hook",
                    "clip": "C1",
                    "phraseIds": ["p1"],
                },
                {
                    "t0": 3.1,
                    "t1": 6.1,
                    "type": "vid",
                    "clip": "C2",
                    "ss": 0,
                    "phraseIds": ["p2"],
                },
            ],
            "hook": {
                "clip": "clips/a.mp4",
                "in": 0,
                "out": 3.2,
                "hookEnd": 3.1,
            },
            "endCard": {"start": 6.1, "hold": 1.1},
        }
        local = {"C1": clip_a, "clips/a.mp4": clip_a, "C2": clip_b, "clips/b.mp4": clip_b}

        out_video = render_timeline_video(
            house,
            local,
            "natural",
            duration,
            WORK / "render",
            crf=28,
            preset="ultrafast",
        )

        frames = _frame_count(out_video)
        expected = int(round(duration * FPS))
        self.assertGreaterEqual(frames, expected - 2)
        self.assertLessEqual(frames, expected + 3)

        black_run = _max_black_run_sec(out_video)
        # End-card ink hold may be near-black; body shots should not insert long black gaps.
        self.assertLess(black_run, 1.25)


if __name__ == "__main__":
    unittest.main()