"""House reel output duration (mirror packages/pipeline houseExportDuration.ts)."""
from __future__ import annotations

from typing import Any

END_HOLD_SEC = 1.1
MAX_EXPORT_SECONDS = 60.0


def _phrase_output_spans(phrases: list[dict[str, Any]]) -> list[dict[str, float]]:
    t = 0.0
    spans: list[dict[str, float]] = []
    for p in phrases:
        dur = float(p.get("e", 0)) - float(p.get("s", 0))
        out_start = t
        out_end = t + dur
        spans.append({"outStart": out_start, "outEnd": out_end})
        t = out_end + float(p.get("gapAfter", 0))
    return spans


def output_timeline_duration_sec(phrases: list[dict[str, Any]]) -> float:
    if not phrases:
        return END_HOLD_SEC
    spans = _phrase_output_spans(phrases)
    last = phrases[-1]
    gap = float(last.get("gapAfter") or 0)
    end = spans[-1]["outEnd"] + gap
    return round(end + END_HOLD_SEC, 2)


def main_voice_probe_duration_sec(house: dict[str, Any]) -> float | None:
    sources = house.get("sources") or {}
    voice_rows = sources.get("voice") or []
    main = next(
        (row for row in voice_rows if isinstance(row, dict) and row.get("id") == "main"),
        None,
    )
    if not main and voice_rows and isinstance(voice_rows[0], dict):
        main = voice_rows[0]
    if not isinstance(main, dict):
        return None
    probe = main.get("mediaProbe") or {}
    if probe.get("probeSource") == "infer":
        return None
    d = probe.get("durationSec")
    try:
        val = float(d)
    except (TypeError, ValueError):
        return None
    if val <= 0:
        return None
    return val


def resolve_house_recipe_duration_sec(
    phrases: list[dict[str, Any]],
    voice_probe_sec: float | None = None,
    max_export_sec: float = MAX_EXPORT_SECONDS,
) -> float:
    from_phrases = output_timeline_duration_sec(phrases)
    resolved = from_phrases
    if voice_probe_sec is not None and voice_probe_sec > 0:
        voice_timeline = float(int(voice_probe_sec + END_HOLD_SEC + 0.999))
        phrase_body_sec = from_phrases - END_HOLD_SEC
        if voice_timeline > from_phrases + 0.35 and phrase_body_sec < voice_probe_sec * 0.92:
            resolved = max(resolved, min(voice_timeline, max_export_sec))
    return min(max(4.0, round(resolved * 100) / 100), max_export_sec)


def resolve_duration_from_recipe(recipe: dict[str, Any]) -> float:
    house = recipe.get("houseProject")
    if isinstance(house, dict):
        phrases = house.get("phrases") or []
        if isinstance(phrases, list) and phrases:
            return resolve_house_recipe_duration_sec(
                phrases,
                main_voice_probe_duration_sec(house),
            )
    raw = recipe.get("durationSec")
    try:
        d = float(raw)
        if d > 0:
            return min(d, MAX_EXPORT_SECONDS)
    except (TypeError, ValueError):
        pass
    if isinstance(house, dict):
        preview = house.get("draftPreview") or {}
        if isinstance(preview, dict):
            try:
                pd = float(preview.get("durationSec"))
                if pd > 0:
                    return min(pd, MAX_EXPORT_SECONDS)
            except (TypeError, ValueError):
                pass
    return MAX_EXPORT_SECONDS