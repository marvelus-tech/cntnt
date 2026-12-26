"""Pillow kinetic captions + end card.

Pack geometry, fonts, and the ink pill guard live in visual_look.py so they
match the Studio preview tokens.
"""
from __future__ import annotations

import math
import subprocess
import tempfile
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFont

from house_export_video import (
    H264_LIMITED_RANGE_ARGS,
    LIMITED_YUV420P_FILTER,
    _probe_duration_sec,
)
from visual_look import (
    ACCENT_RGB,
    INDIE_STROKE_RGBA,
    INK_PILL_GUARD_RGBA,
    STYLE_PACKS,
    TECH_LINE_PILL_RGBA,
    font_path,
    resolve_visual,
)

WIDTH = 1080
HEIGHT = 1920
FPS = 30

CREAM = (239, 234, 216)
INK = (16, 17, 14)
END_BG = (16, 18, 14)
WHITE = (255, 255, 255)


def _load_font(path: Path, size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    if path.is_file():
        return ImageFont.truetype(str(path), size=max(8, size))
    return ImageFont.load_default()


def _ease_out_cubic(x: float) -> float:
    x = max(0.0, min(1.0, x))
    return 1.0 - (1.0 - x) ** 3


def _block_role(block: dict[str, Any]) -> str:
    if block.get("role") == "hook" or block.get("hook") is True:
        return "hook"
    return "body"


def _anchor(pack: dict[str, Any], role: str) -> tuple[str, int, int]:
    if role == "hook":
        return pack["hook_align"], int(pack["hook_x"]), int(pack["hook_y"])
    return pack["body_align"], int(pack["body_x"]), int(pack["body_y"])


def _font_key(pack: dict[str, Any], kind: str | None) -> str:
    if kind == "I":
        return str(pack["contrast"])
    return str(pack["primary"])


def _token_fill(
    token: dict[str, Any],
    pack: dict[str, Any],
    accent: tuple[int, int, int],
) -> tuple[int, int, int]:
    kind = token.get("kind")
    color = token.get("color")
    treatment = pack["treatment"]
    # Indie tints the whole line with the accent. Stroke keeps it readable.
    if treatment == "stroke":
        return accent
    emphasis = color == "accent" or kind in ("accent", "I")
    if treatment == "pill":
        return accent if emphasis else WHITE
    if treatment == "editorial" and (emphasis or kind == "I"):
        return accent
    if color == "ink":
        return INK
    if emphasis and kind == "accent":
        return accent
    if color == "accent":
        return accent
    return tuple(pack["base"])  # type: ignore[return-value]


def _draw_shadow(
    draw: ImageDraw.ImageDraw,
    xy: tuple[int, int],
    text: str,
    font: ImageFont.ImageFont,
    alpha: int,
) -> None:
    x, y = xy
    for dx, dy, blur_a in ((2, 4, 180), (0, 1, 140)):
        draw.text(
            (x + dx, y + dy),
            text,
            font=font,
            fill=(0, 0, 0, int(blur_a * alpha / 255)),
        )


def _visible_alpha(t_sec: float, at: float, t1: float) -> int:
    appear = min(0.16, float(t1 - at))
    prog = _ease_out_cubic((t_sec - at) / appear) if appear > 0 else 1.0
    alpha = int(255 * prog)
    if t_sec > t1 - 0.08:
        alpha = int(alpha * max(0, (t1 - t_sec) / 0.08))
    return alpha


def _measure_line(
    draw: ImageDraw.ImageDraw,
    specs: list[dict[str, Any]],
    max_width: int,
    gap: int,
) -> tuple[list[int], int]:
    """Measure the whole line, then shrink every face together so it fits max_width."""

    def widths() -> list[int]:
        return [int(draw.textlength(s["text"], font=s["font"])) for s in specs]

    measured = widths()
    total = sum(measured) + gap * max(0, len(specs) - 1)
    if max_width > 0 and total > max_width and total > 0:
        scale = max_width / total
        for spec in specs:
            spec["size"] = max(18, int(spec["size"] * scale))
            spec["font"] = _load_font(spec["path"], spec["size"])
        measured = widths()
        total = sum(measured) + gap * max(0, len(specs) - 1)
    return measured, total


def _line_start(align: str, x_anchor: int, total: int, max_width: int) -> int:
    if align == "center":
        # Center in the frame, then pull back inside the pack's max width.
        x = int((WIDTH - total) / 2)
        band = max_width if max_width > 0 else WIDTH - 120
        left = int((WIDTH - band) / 2)
        return max(left, min(x, left + band - total))
    return x_anchor


def render_caption_frame(
    captions: list[dict[str, Any]],
    end_card: dict[str, Any] | None,
    brand: dict[str, Any],
    t_sec: float,
    visual: dict[str, Any] | None = None,
) -> Image.Image:
    look = resolve_visual(visual)
    pack = STYLE_PACKS[look["stylePack"]]
    accent = ACCENT_RGB[look["accentColor"]]
    img = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    for block in captions:
        t0 = float(block.get("t0", 0))
        t1 = float(block.get("t1", t0))
        if t_sec < t0 - 0.35 or t_sec > t1:
            continue
        role = _block_role(block)
        align, x_anchor, y = _anchor(pack, role)
        gap = 10
        for line in block.get("lines") or []:
            line_size = max((int(t.get("size", 140)) for t in line), default=140)
            specs: list[dict[str, Any]] = []
            for token in line:
                at = float(token.get("at", t0))
                if t_sec < at:
                    continue
                alpha = _visible_alpha(t_sec, at, t1)
                if alpha <= 0:
                    continue
                kind = token.get("kind")
                text = str(token.get("text", ""))
                if kind == "B" and look["stylePack"] == "bold_clean" and text.islower():
                    text = text.upper()
                size = int(token.get("size", 140))
                if kind == "I" and look["stylePack"] == "bold_clean":
                    size = int(size * 1.12)
                path = font_path(_font_key(pack, kind if isinstance(kind, str) else None))
                fill = _token_fill(token, pack, accent)
                specs.append(
                    {
                        "text": text,
                        "size": size,
                        "path": path,
                        "font": _load_font(path, size),
                        "fill": fill,
                        "alpha": alpha,
                        "kind": kind,
                    }
                )
            if role == "hook" and pack["treatment"] == "pill" and specs:
                # Steady bar, not a blink, so a single export frame is deterministic.
                cursor_size = int(specs[-1]["size"])
                cursor_path = font_path(str(pack["primary"]))
                specs.append(
                    {
                        "text": "|",
                        "size": cursor_size,
                        "path": cursor_path,
                        "font": _load_font(cursor_path, cursor_size),
                        "fill": accent,
                        "alpha": int(specs[-1]["alpha"]),
                        "kind": "cursor",
                    }
                )
            if not specs:
                y += int(line_size * 0.86)
                continue

            max_width = int(pack["max_width"])
            # Line pill padding has to stay inside the pack's safe width.
            pad_x, pad_y, radius = (28, 16, 18) if pack["treatment"] == "pill" else (0, 0, 0)
            text_budget = max(80, max_width - pad_x * 2)
            widths, total = _measure_line(draw, specs, text_budget, gap)
            x = _line_start(align, x_anchor, total, text_budget)
            if align == "left":
                x = x_anchor
            rise = 0
            if specs:
                rise = int(18 * (1.0 - specs[0]["alpha"] / 255))
            ty = y - rise
            line_alpha = max(s["alpha"] for s in specs)
            top = ty
            bottom = ty + max(s["size"] for s in specs)
            if pad_x:
                pill = (
                    TECH_LINE_PILL_RGBA
                    if pack["treatment"] == "pill"
                    else INK_PILL_GUARD_RGBA
                )
                fill_a = int(pill[3] * line_alpha / 255)
                draw.rounded_rectangle(
                    [
                        x - pad_x,
                        top - pad_y,
                        x + total + pad_x,
                        bottom + pad_y,
                    ],
                    radius=radius,
                    fill=(pill[0], pill[1], pill[2], fill_a),
                )
            cursor_x = x
            for spec, width in zip(specs, widths):
                fill = spec["fill"]
                alpha = int(spec["alpha"])
                # Ink on a style without a dark pill gets its own cream chip.
                if fill == INK and pack["treatment"] != "pill":
                    bbox = draw.textbbox((cursor_x, ty), spec["text"], font=spec["font"])
                    guard_a = int(INK_PILL_GUARD_RGBA[3] * alpha / 255)
                    draw.rounded_rectangle(
                        [bbox[0] - 16, bbox[1] - 8, bbox[2] + 16, bbox[3] + 8],
                        radius=12,
                        fill=(*INK_PILL_GUARD_RGBA[:3], guard_a),
                    )
                if pack["treatment"] in ("shadow", "stroke"):
                    _draw_shadow(draw, (cursor_x, ty), spec["text"], spec["font"], alpha)
                stroke = pack["treatment"] == "stroke" and spec["kind"] != "cursor"
                draw.text(
                    (cursor_x, ty),
                    spec["text"],
                    font=spec["font"],
                    fill=(*fill, alpha),
                    stroke_width=4 if stroke else 0,
                    stroke_fill=(
                        INDIE_STROKE_RGBA[0],
                        INDIE_STROKE_RGBA[1],
                        INDIE_STROKE_RGBA[2],
                        int(INDIE_STROKE_RGBA[3] * alpha / 255),
                    )
                    if stroke
                    else None,
                )
                cursor_x += width + gap
            y += int(max(line_size, max(s["size"] for s in specs)) * 0.86)

    if end_card and t_sec >= float(end_card.get("start", 1e9)):
        img = _draw_end_card(
            img, end_card, brand, t_sec, pack, accent, look["accentColor"]
        )
    return img


def _draw_end_card(
    img: Image.Image,
    end_card: dict[str, Any],
    brand: dict[str, Any],
    t_sec: float,
    pack: dict[str, Any],
    accent: tuple[int, int, int],
    accent_id: str,
) -> Image.Image:
    hold = float(end_card.get("hold", 1))
    rel = t_sec - float(end_card.get("start", 0))
    if rel > hold + 0.3:
        return img
    bg = Image.new("RGBA", (WIDTH, HEIGHT), (*END_BG, 255))
    img = Image.alpha_composite(bg, img)
    draw = ImageDraw.Draw(img)
    name_font = _load_font(font_path(str(pack["primary"])), 96)
    handle_font = _load_font(font_path(str(pack["contrast"])), 56)
    name = str(brand.get("name", ""))
    handle = str(brand.get("handle", ""))
    cx = WIDTH // 2
    cy = 970
    name_fill = accent if pack["treatment"] == "stroke" else tuple(pack["base"])
    for label, font, dy, delay, fill in (
        (name, name_font, -40, 0.02, name_fill),
        (handle, handle_font, 70, 0.14, accent),
    ):
        if not label:
            continue
        ap = min(0.18, hold)
        prog = _ease_out_cubic(max(0, (rel - delay)) / ap) if ap > 0 else 1.0
        alpha = int(255 * prog)
        ty = cy + dy - int(12 * (1.0 - prog))
        tw = int(draw.textlength(label, font=font))
        x = int(cx - tw / 2)
        # Ink handle on the dark end card gets the same cream chip as captions.
        if accent_id == "ink" and fill == accent and pack["treatment"] != "pill":
            bbox = draw.textbbox((x, ty), label, font=font)
            draw.rounded_rectangle(
                [bbox[0] - 22, bbox[1] - 10, bbox[2] + 22, bbox[3] + 10],
                radius=14,
                fill=(*INK_PILL_GUARD_RGBA[:3], int(INK_PILL_GUARD_RGBA[3] * alpha / 255)),
            )
        if pack["treatment"] in ("shadow", "stroke"):
            _draw_shadow(draw, (x, ty), label, font, alpha)
        stroke = pack["treatment"] == "stroke"
        draw.text(
            (x, ty),
            label,
            font=font,
            fill=(*fill, alpha),
            stroke_width=4 if stroke else 0,
            stroke_fill=(
                *INDIE_STROKE_RGBA[:3],
                int(INDIE_STROKE_RGBA[3] * alpha / 255),
            )
            if stroke
            else None,
        )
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
    visual: dict[str, Any] | None = None,
) -> None:
    """Decode base, composite RGBA caption frames, re-encode H.264."""
    base_duration = _probe_duration_sec(base_mp4)
    effective_sec = duration_sec
    if base_duration is not None and base_duration > 0.05:
        effective_sec = min(duration_sec, base_duration)
    n_frames = max(1, int(math.ceil(effective_sec * FPS)))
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
                "-t",
                str(max(0.05, effective_sec)),
                str(out_mp4),
            ],
            stdin=subprocess.PIPE,
            stderr=stderr_f,
        )
        assert enc.stdin is not None
        for i in range(n_frames):
            t = i / FPS
            frame = render_caption_frame(captions, end_card, brand, t, visual)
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
