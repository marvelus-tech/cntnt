"""Pillow kinetic captions + end card (reference docs/reel-app-build-prompt §9–10)."""
from __future__ import annotations

import math
import subprocess
import tempfile
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFont

from house_export_video import H264_LIMITED_RANGE_ARGS, LIMITED_YUV420P_FILTER

WIDTH = 1080
HEIGHT = 1920
FPS = 30

CREAM = (239, 234, 216)
ACCENT = (200, 245, 90)
INK = (16, 17, 14)
END_BG = (16, 18, 14)

FONT_MAIN = Path("/opt/cntnt/fonts/Inter-Black.ttf")
FONT_CONTRAST = Path("/opt/cntnt/fonts/InstrumentSerif-Italic.ttf")


def _load_font(path: Path, size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    if path.is_file():
        return ImageFont.truetype(str(path), size=size)
    return ImageFont.load_default()


def _ease_out_cubic(x: float) -> float:
    x = max(0.0, min(1.0, x))
    return 1.0 - (1.0 - x) ** 3


def _token_color(token: dict[str, Any]) -> tuple[int, int, int]:
    c = token.get("color")
    if c == "accent":
        return ACCENT
    if c == "ink":
        return INK
    return CREAM


def _draw_token_shadow(draw: ImageDraw.ImageDraw, xy: tuple[int, int], text: str, font) -> None:
    x, y = xy
    for dx, dy, blur_a in ((2, 4, 180), (0, 1, 140)):
        draw.text((x + dx, y + dy), text, font=font, fill=(0, 0, 0, blur_a))


def render_caption_frame(
    captions: list[dict[str, Any]],
    end_card: dict[str, Any] | None,
    brand: dict[str, Any],
    t_sec: float,
) -> Image.Image:
    img = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    for block in captions:
        t0 = float(block.get("t0", 0))
        t1 = float(block.get("t1", t0))
        if t_sec < t0 - 0.35 or t_sec > t1:
            continue
        y = int(block.get("y", 280))
        use_box = bool(block.get("box"))
        for line in block.get("lines") or []:
            x = 84
            line_size = max(
                (int(t.get("size", 140)) for t in line),
                default=140,
            )
            for token in line:
                at = float(token.get("at", t0))
                if t_sec < at:
                    continue
                appear = min(0.16, float(t1 - at))
                prog = _ease_out_cubic((t_sec - at) / appear) if appear > 0 else 1.0
                alpha = int(255 * prog)
                if t_sec > t1 - 0.08:
                    alpha = int(alpha * max(0, (t1 - t_sec) / 0.08))
                size = int(token.get("size", 140))
                kind = token.get("kind")
                font_path = FONT_CONTRAST if kind == "I" else FONT_MAIN
                font = _load_font(font_path, size)
                text = str(token.get("text", ""))
                if kind == "B" and text.islower():
                    text = text.upper()
                color = _token_color(token)
                rise = int(18 * (1.0 - prog))
                ty = y - rise
                if use_box:
                    bbox = draw.textbbox((x, ty), text, font=font)
                    pad = 22
                    draw.rounded_rectangle(
                        [
                            bbox[0] - pad,
                            bbox[1] - pad,
                            bbox[2] + pad,
                            bbox[3] + pad,
                        ],
                        radius=14,
                        fill=(*INK, int(235 * alpha / 255)),
                    )
                _draw_token_shadow(draw, (x, ty), text, font)
                draw.text((x, ty), text, font=font, fill=(*color, alpha))
                x += int(draw.textlength(text, font=font) * 0.92) + 8
            y += int(line_size * 0.86)

    if end_card and t_sec >= float(end_card.get("start", 1e9)):
        hold = float(end_card.get("hold", 1))
        rel = t_sec - float(end_card.get("start", 0))
        if rel <= hold + 0.3:
            bg = Image.new("RGBA", (WIDTH, HEIGHT), (*END_BG, 255))
            img = Image.alpha_composite(bg, img)
            draw = ImageDraw.Draw(img)
            cx = WIDTH // 2
            cy = 970
            name_font = _load_font(FONT_MAIN, 96)
            handle_font = _load_font(FONT_CONTRAST, 56)
            name = str(brand.get("name", ""))
            handle = str(brand.get("handle", ""))
            for label, font, dy, delay in (
                (name, name_font, -40, 0.02),
                (handle, handle_font, 60, 0.14),
            ):
                if not label:
                    continue
                ap = min(0.18, hold)
                prog = _ease_out_cubic(max(0, (rel - delay)) / ap) if ap > 0 else 1.0
                alpha = int(255 * prog)
                ty = cy + dy - int(12 * (1.0 - prog))
                tw = draw.textlength(label, font=font)
                fill = CREAM if font is name_font else ACCENT
                _draw_token_shadow(draw, (int(cx - tw / 2), ty), label, font)
                draw.text((cx - tw / 2, ty), label, font=font, fill=(*fill, alpha))
    return img


def _ffmpeg_stderr_tail(stderr_file) -> str:
    stderr_file.seek(0)
    raw = stderr_file.read()
    if not raw:
        return ""
    return raw.decode("utf-8", errors="replace")[-4000:]


def pipe_overlay_video(
    base_mp4: Path,
    captions: list[dict[str, Any]],
    end_card: dict[str, Any] | None,
    brand: dict[str, Any],
    duration_sec: float,
    out_mp4: Path,
    crf: int = 15,
    preset: str = "medium",
) -> None:
    """Decode base, composite RGBA caption frames, re-encode H.264."""
    n_frames = max(1, int(math.ceil(duration_sec * FPS)))
    stderr_f = tempfile.TemporaryFile(mode="w+b")
    try:
        enc = subprocess.Popen(
            [
                "ffmpeg",
                "-y",
                "-f",
                "rawvideo",
                "-pix_fmt",
                "rgba",
                "-s",
                f"{WIDTH}x{HEIGHT}",
                "-r",
                str(FPS),
                "-i",
                "-",
                "-i",
                str(base_mp4),
                "-filter_complex",
                f"[1:v][0:v]overlay=format=auto,{LIMITED_YUV420P_FILTER}[v]",
                "-map",
                "[v]",
                "-map",
                "1:a?",
                "-c:v",
                "libx264",
                "-preset",
                preset,
                "-crf",
                str(crf),
                "-profile:v",
                "high",
                *H264_LIMITED_RANGE_ARGS,
                "-c:a",
                "copy",
                "-movflags",
                "+faststart",
                "-shortest",
                str(out_mp4),
            ],
            stdin=subprocess.PIPE,
            stderr=stderr_f,
        )
        assert enc.stdin is not None
        for i in range(n_frames):
            t = i / FPS
            frame = render_caption_frame(captions, end_card, brand, t)
            try:
                enc.stdin.write(frame.tobytes())
            except BrokenPipeError:
                break
        try:
            enc.stdin.close()
        except BrokenPipeError:
            pass
        rc = enc.wait()
        err_tail = _ffmpeg_stderr_tail(stderr_f)
        if rc != 0:
            detail = err_tail or "(no ffmpeg stderr)"
            raise RuntimeError(f"caption overlay ffmpeg failed (exit {rc}): {detail}")
        if not out_mp4.is_file() or out_mp4.stat().st_size <= 0:
            detail = err_tail or "(no ffmpeg stderr)"
            raise RuntimeError(f"caption overlay produced no output: {detail}")
    finally:
        stderr_f.close()