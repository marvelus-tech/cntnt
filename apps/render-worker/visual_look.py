"""Look tokens for the Modal render worker.

Keep COLOR_GRADE_FILTERS identical to COLOR_GRADE_FFMPEG in
packages/edit-recipe/src/visualLook.ts. CSS preview filters live there too.
"""
from __future__ import annotations

from pathlib import Path
from typing import Any

FONT_DIR = Path("/opt/cntnt/fonts")

FONT_FILES = {
    "inter_black": "Inter-Black.ttf",
    "instrument_regular": "InstrumentSerif-Regular.ttf",
    "instrument_italic": "InstrumentSerif-Italic.ttf",
    "lora_bold": "Lora-Bold.ttf",
    "jetbrains_medium": "JetBrainsMono-Medium.ttf",
}

STYLE_PACK_IDS = ("bold_clean", "editorial", "indie_film", "tech")
COLOR_GRADE_IDS = ("natural", "warm_film", "moody_tungsten")
ACCENT_IDS = ("white", "butter", "amber", "lime", "blush", "ink")

DEFAULT_STYLE_PACK = "bold_clean"
DEFAULT_COLOR_GRADE = "natural"
DEFAULT_ACCENT = "lime"

# Warm cream #F7F3E9 at 90% alpha. Ink on a non-pill style sits on this chip.
INK_PILL_GUARD_RGBA = (247, 243, 233, 230)
TECH_LINE_PILL_RGBA = (16, 18, 20, 184)  # rgba(16,18,20,0.72)
INDIE_STROKE_RGBA = (14, 14, 14, 240)

ACCENT_RGB = {
    "white": (255, 255, 255),
    "butter": (246, 237, 126),
    "amber": (242, 201, 76),
    "lime": (200, 245, 90),
    "blush": (244, 167, 185),
    "ink": (16, 17, 14),
}

COLOR_GRADE_FILTERS = {
    "natural": "eq=contrast=1.08:saturation=1.1:gamma=0.97",
    "warm_film": (
        "curves=r='0/0 0.35/0.42 0.7/0.78 1/1'"
        ":g='0/0 0.45/0.48 1/0.96'"
        ":b='0/0.05 0.5/0.4 1/0.84',"
        "colorbalance=rs=0.06:gs=0.02:bs=-0.08:rm=0.04:bm=-0.05,"
        "eq=contrast=1.04:saturation=0.95:gamma=1.02"
    ),
    "moody_tungsten": (
        "eq=contrast=1.15:saturation=0.9:gamma=0.92:brightness=-0.04,"
        "colorbalance=rs=0.08:gs=-0.02:bs=-0.1:rm=0.04:bm=-0.06:rh=0.05:bh=-0.08,"
        "vignette=angle=PI/4"
    ),
}

# Placement is in 1080x1920. Hook slots differ only where the spec splits them.
STYLE_PACKS: dict[str, dict[str, Any]] = {
    "bold_clean": {
        "body_align": "center",
        "hook_align": "center",
        "body_x": 60,
        "hook_x": 60,
        "body_y": 1120,
        "hook_y": 320,
        "max_width": 960,
        "base": (239, 234, 216),
        "primary": "inter_black",
        "contrast": "instrument_italic",
        "treatment": "shadow",
    },
    "editorial": {
        "body_align": "left",
        "hook_align": "left",
        "body_x": 76,
        "hook_x": 76,
        "body_y": 1260,
        "hook_y": 1260,
        "max_width": 760,
        "base": (247, 243, 233),
        "primary": "instrument_regular",
        "contrast": "instrument_italic",
        "treatment": "editorial",
    },
    "indie_film": {
        "body_align": "center",
        "hook_align": "center",
        "body_x": 110,
        "hook_x": 110,
        "body_y": 1150,
        "hook_y": 1150,
        "max_width": 860,
        "base": (246, 237, 126),
        "primary": "lora_bold",
        "contrast": "lora_bold",
        "treatment": "stroke",
    },
    "tech": {
        "body_align": "center",
        "hook_align": "left",
        "body_x": 84,
        "hook_x": 84,
        "body_y": 940,
        "hook_y": 420,
        "max_width": 900,
        "base": (255, 255, 255),
        "primary": "jetbrains_medium",
        "contrast": "jetbrains_medium",
        "treatment": "pill",
    },
}


def font_path(key: str) -> Path:
    return FONT_DIR / FONT_FILES[key]


def resolve_visual(visual: dict[str, Any] | None) -> dict[str, str]:
    """Omitted fields become bold_clean, natural, lime."""
    row = visual if isinstance(visual, dict) else {}
    style = row.get("stylePack")
    grade = row.get("colorGrade")
    accent = row.get("accentColor")
    return {
        "stylePack": style if style in STYLE_PACKS else DEFAULT_STYLE_PACK,
        "colorGrade": grade if grade in COLOR_GRADE_FILTERS else DEFAULT_COLOR_GRADE,
        "accentColor": accent if accent in ACCENT_RGB else DEFAULT_ACCENT,
    }
