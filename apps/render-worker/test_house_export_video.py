"""Smoke: house export video segment from lavfi source (no blob)."""
from __future__ import annotations

import subprocess
import unittest
import unittest.mock
from pathlib import Path

from house_export_video import (
    LIMITED_YUV420P_FILTER,
    _video_grade_filter,
    render_shot_segment,
)
from visual_look import COLOR_GRADE_FILTERS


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

    def test_render_shot_segment_uses_trim_filter_not_second_ss(self) -> None:
        work = Path("/tmp/house_export_seek_order")
        work.mkdir(parents=True, exist_ok=True)
        src = work / "src_seek.mp4"
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-f",
                "lavfi",
                "-i",
                "testsrc=size=720x1280:rate=30:duration=3",
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
                str(src),
            ],
            check=True,
            capture_output=True,
        )
        out = work / "shot_seek.mp4"
        with unittest.mock.patch(
            "house_export_video.subprocess.run",
            wraps=subprocess.run,
        ) as run_mock:
            render_shot_segment(
                {"t0": 0, "t1": 1, "type": "vid", "clip": "C1", "ss": 1.0},
                None,
                {"C1": src},
                "natural",
                out,
                crf=28,
                preset="ultrafast",
            )
        cmd = list(run_mock.call_args.args[0])
        i_idx = cmd.index("-i")
        vf_idx = cmd.index("-vf")
        vf = cmd[vf_idx + 1]
        ss_indices = [i for i, tok in enumerate(cmd) if tok == "-ss"]
        self.assertGreaterEqual(len(ss_indices), 1)
        self.assertTrue(all(idx < i_idx for idx in ss_indices))
        self.assertIn("trim=start=", vf)

    def _distinct_frame_ratio(self, path: Path, samples: int = 20) -> float:
        proc = subprocess.run(
            [
                "ffmpeg",
                "-v",
                "error",
                "-i",
                str(path),
                "-vf",
                f"fps={samples},scale=64:64,format=gray",
                "-frames:v",
                str(samples),
                "-f",
                "rawvideo",
                "-pix_fmt",
                "gray",
                "-",
            ],
            capture_output=True,
            check=True,
        )
        data = proc.stdout
        if not data:
            return 0.0
        frame_size = len(data) // samples
        if frame_size <= 0:
            return 0.0
        unique = {
            data[i : i + frame_size]
            for i in range(0, frame_size * samples, frame_size)
        }
        return len(unique) / float(samples)

    def test_render_hook_long_slot_keeps_speed_one(self) -> None:
        work = Path("/tmp/house_export_hook_speed")
        work.mkdir(parents=True, exist_ok=True)
        src = work / "src_hook.mp4"
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-f",
                "lavfi",
                "-i",
                "testsrc=size=720x1280:rate=60:duration=6",
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
                str(src),
            ],
            check=True,
            capture_output=True,
        )
        out = work / "hook_long.mp4"
        with unittest.mock.patch(
            "house_export_video.subprocess.run",
            wraps=subprocess.run,
        ) as run_mock:
            render_shot_segment(
                {"t0": 0, "t1": 10.53, "type": "hook", "clip": "C1"},
                {"in": 0.25, "out": 5.15, "clip": "src_hook.mp4"},
                {"C1": src},
                "natural",
                out,
                crf=28,
                preset="ultrafast",
            )
        cmd = list(run_mock.call_args.args[0])
        vf_str = cmd[cmd.index("-vf") + 1]
        self.assertNotIn("setpts=PTS/0.", vf_str)
        self.assertNotRegex(vf_str, r"setpts=PTS/0\.[0-9]")

        render_shot_segment(
            {"t0": 0, "t1": 2.0, "type": "hook", "clip": "C1"},
            {"in": 0.25, "out": 5.15, "clip": "src_hook.mp4"},
            {"C1": src},
            "natural",
            out,
            crf=28,
            preset="ultrafast",
        )
        ratio = self._distinct_frame_ratio(out, samples=24)
        self.assertGreaterEqual(
            ratio,
            0.65,
            f"hook should stay ~30fps cadence, distinct ratio={ratio:.2f}",
        )

    def test_render_shot_segment_60fps_hevc_low_duplicate_frames(self) -> None:
        work = Path("/tmp/house_export_60fps_hevc")
        work.mkdir(parents=True, exist_ok=True)
        src = work / "src_60fps.mp4"
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-f",
                "lavfi",
                "-i",
                "testsrc=size=720x1280:rate=60:duration=2",
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
                str(src),
            ],
            check=True,
            capture_output=True,
        )
        out = work / "shot_60fps.mp4"

        render_shot_segment(
            {"t0": 0, "t1": 1, "type": "vid", "clip": "C1", "ss": 0.2},
            None,
            {"C1": src},
            "natural",
            out,
            crf=28,
            preset="ultrafast",
        )
        ratio = self._distinct_frame_ratio(out)
        self.assertGreaterEqual(
            ratio,
            0.7,
            f"expected smooth 30fps cadence, distinct frame ratio={ratio:.2f}",
        )

    def test_render_shot_segment_clamps_past_eof(self) -> None:
        work = Path("/tmp/house_export_clamp_eof")
        work.mkdir(parents=True, exist_ok=True)
        src = work / "short.mp4"
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-f",
                "lavfi",
                "-i",
                "testsrc=size=480x640:rate=30:duration=0.4",
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
                str(src),
            ],
            check=True,
            capture_output=True,
        )
        out = work / "shot_clamped.mp4"
        render_shot_segment(
            {"t0": 0, "t1": 0.35, "type": "vid", "clip": "C1", "ss": 5.0},
            None,
            {"C1": src},
            "natural",
            out,
            crf=28,
            preset="ultrafast",
        )
        probe = subprocess.run(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "default=nokey=1:noprint_wrappers=1",
                str(out),
            ],
            capture_output=True,
            text=True,
            check=True,
        )
        duration = float(probe.stdout.strip())
        self.assertGreaterEqual(duration, 0.08)
        self.assertLessEqual(duration, 0.45)

    def test_render_shot_segment_normalizes_yuvj420p_to_limited_yuv420p(self) -> None:
        work = Path("/tmp/house_export_yuvj_smoke")
        work.mkdir(parents=True, exist_ok=True)
        src = work / "src_fullrange.mp4"
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-f",
                "lavfi",
                "-i",
                "color=c=blue:s=720x1280:d=2:r=30",
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuvj420p",
                str(src),
            ],
            check=True,
            capture_output=True,
        )
        out = work / "shot_limited.mp4"
        render_shot_segment(
            {"t0": 0, "t1": 1, "type": "vid", "clip": "C1"},
            None,
            {"C1": src},
            {"contrast": 1.08, "saturation": 1.1, "gamma": 0.97},
            out,
            crf=28,
            preset="ultrafast",
        )
        probe = subprocess.run(
            [
                "ffprobe",
                "-v",
                "error",
                "-select_streams",
                "v:0",
                "-show_entries",
                "stream=pix_fmt,color_range",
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
        self.assertEqual(stream["pix_fmt"], "yuv420p")
        self.assertNotEqual(stream["pix_fmt"], "yuvj420p")


class VideoGradeFilterTest(unittest.TestCase):
    def test_presets_and_legacy_eq_dict(self) -> None:
        self.assertEqual(_video_grade_filter("natural"), COLOR_GRADE_FILTERS["natural"])
        self.assertEqual(
            _video_grade_filter("warm_film"), COLOR_GRADE_FILTERS["warm_film"]
        )
        self.assertEqual(
            _video_grade_filter({"colorGrade": "moody_tungsten"}),
            COLOR_GRADE_FILTERS["moody_tungsten"],
        )
        self.assertIn("curves=", COLOR_GRADE_FILTERS["warm_film"])
        self.assertIn("colorbalance=", COLOR_GRADE_FILTERS["warm_film"])
        self.assertIn("vignette=", COLOR_GRADE_FILTERS["moody_tungsten"])
        self.assertEqual(
            _video_grade_filter(
                {"contrast": 1.2, "saturation": 0.9, "gamma": 1.0, "brightness": -0.03}
            ),
            "eq=contrast=1.2:saturation=0.9:gamma=1.0:brightness=-0.03",
        )
        self.assertEqual(_video_grade_filter(None), COLOR_GRADE_FILTERS["natural"])

    def test_ffmpeg_strings_match_typescript_tokens(self) -> None:
        ts = (
            Path(__file__).resolve().parents[2]
            / "packages"
            / "edit-recipe"
            / "src"
            / "visualLook.ts"
        )
        text = ts.read_text(encoding="utf-8")
        for filt in COLOR_GRADE_FILTERS.values():
            self.assertIn(filt, text)

    def test_lavfi_smoke_each_grade(self) -> None:
        for name, filt in COLOR_GRADE_FILTERS.items():
            vf = f"{filt},{LIMITED_YUV420P_FILTER}"
            proc = subprocess.run(
                [
                    "ffmpeg",
                    "-hide_banner",
                    "-y",
                    "-f",
                    "lavfi",
                    "-i",
                    "color=c=red:s=320x240:d=0.2:r=30",
                    "-vf",
                    vf,
                    "-frames:v",
                    "2",
                    "-f",
                    "null",
                    "-",
                ],
                capture_output=True,
            )
            self.assertEqual(proc.returncode, 0, f"{name} failed: {proc.stderr[-400:]!r}")


if __name__ == "__main__":
    unittest.main()