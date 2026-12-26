"""Assemble house voice WAV on export (stages 4–6)."""
from __future__ import annotations

from pathlib import Path
from typing import Any

from house_export_media import recipe_source_urls
from house_ffmpeg import run_stage1_extract_with_fallback
from house_rnnoise import resolve_rnnoise_models_dir, rnnoise_weights_ready


def _stage1_af_chain(take_id: str, row: dict[str, Any] | None = None) -> str | None:
    import os

    if os.environ.get("SOSHL_HOUSE_AUDIO_PRESET", "").strip().lower() in (
        "v1",
        "soshl_house_voice_v1",
    ):
        return None
    mdir = resolve_rnnoise_models_dir()
    if not rnnoise_weights_ready(mdir):
        return None
    quiet = None
    if row:
        stretches = row.get("quietStretches") or []
        if stretches and isinstance(stretches[0], (list, tuple)):
            quiet = stretches[0]
        elif row.get("quiet"):
            quiet = row.get("quiet")
    start, end = (0.15, 1.30)
    if take_id == "outro":
        start, end = (0.05, 0.60)
    if quiet and len(quiet) >= 2:
        start, end = float(quiet[0]), float(quiet[1])
    if take_id == "outro":
        return (
            f"volume=10dB,highpass=f=80:poles=2,highpass=f=80:poles=2,"
            f"arnndn=m={mdir}/bd.rnnn:mix=1.0,arnndn=m={mdir}/sh.rnnn:mix=0.5,"
            f"asendcmd=c='{start:.2f} afftdn sn start;{end:.2f} afftdn sn stop',"
            "afftdn=nr=8:nf=-55:tn=0:ad=0.5:gs=8"
        )
    return (
        f"volume=8dB,highpass=f=80:poles=2,highpass=f=80:poles=2,"
        f"arnndn=m={mdir}/bd.rnnn:mix=0.8,"
        f"asendcmd=c='{start:.2f} afftdn sn start;{end:.2f} afftdn sn stop',"
        "afftdn=nr=6:nf=-55:tn=0:ad=0.5:gs=8"
    )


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


def _download_voice_wav(
    take_id: str,
    row: dict[str, Any],
    urls: dict[str, str],
    work: Path,
    token: str | None,
) -> Path | None:
    wav_key = f"voice:{take_id}:wav"
    if wav_key in urls:
        dest = work / "audio" / f"{take_id}_48k.wav"
        dest.parent.mkdir(parents=True, exist_ok=True)
        if not dest.is_file():
            from house_export_media import _download_https_blob

            _download_https_blob(urls[wav_key], dest, token)
        return dest
    fpath = str(row.get("file") or "")
    src_url = urls.get(fpath) or urls.get(f"voice:{take_id}:src")
    if not src_url:
        return None
    src_local = work / "audio" / f"{take_id}_src{Path(fpath).suffix or '.bin'}"
    src_local.parent.mkdir(parents=True, exist_ok=True)
    if not src_local.is_file():
        from house_export_media import _download_https_blob

        _download_https_blob(src_url, src_local, token)
    out = work / "audio" / f"{take_id}_48k.wav"
    stage1 = _stage1_af_chain(take_id, row)
    try:
        run_stage1_extract_with_fallback(
            src_local,
            out,
            take_id,
            stage1,
            pcm_s16le=False,
        )
    except Exception as exc:  # noqa: BLE001
        from house_ffmpeg import FfmpegFailedError

        if isinstance(exc, FfmpegFailedError):
            raise RuntimeError(str(exc)) from exc
        raise
    return out


def build_master_audio(
    recipe: dict[str, Any],
    work: Path,
    token: str | None,
) -> tuple[Path, dict[str, Any]]:
    house = recipe.get("houseProject") or {}
    phrases = house.get("phrases") or []
    from house_export_duration import resolve_duration_from_recipe

    duration = resolve_duration_from_recipe(recipe)
    urls = recipe_source_urls(recipe)
    takes_in: list[dict[str, Any]] = []
    for row in (house.get("sources") or {}).get("voice") or []:
        if not isinstance(row, dict):
            continue
        take_id = str(row.get("id") or "main")
        wav_path = _download_voice_wav(take_id, row, urls, work, token)
        if wav_path:
            takes_in.append({"takeId": take_id, "wavPath": str(wav_path)})

    if not takes_in:
        raise ValueError("export requires at least one voice take with a reachable URL")

    spans = _phrase_output_spans(phrases)
    asm_phrases = []
    for i, p in enumerate(phrases):
        sp = spans[i] if i < len(spans) else {"outStart": 0.0, "outEnd": 0.0}
        asm_phrases.append(
            {
                "id": p.get("id"),
                "takeId": p.get("src", "main"),
                "src": p.get("src"),
                "s": p.get("s"),
                "e": p.get("e"),
                "outStart": sp["outStart"],
                "outEnd": sp["outEnd"],
                "kind": p.get("kind", "line"),
            }
        )

    sfx = house.get("sfx") or {}
    whoosh = bool(house.get("whooshEnabled", sfx.get("whoosh", True)))
    cuts = [float(x) for x in (sfx.get("cuts") or [])]
    main_voice = next(
        (v for v in (house.get("sources") or {}).get("voice") or [] if v.get("id") == "main"),
        None,
    )
    quiet = main_voice.get("quietStretches") if main_voice else None
    if not quiet and main_voice and main_voice.get("quiet"):
        quiet = [main_voice["quiet"]]
    if not quiet:
        quiet = []

    from house_audio_assembly import assemble_from_payload

    payload = {
        "takes": takes_in,
        "phrases": asm_phrases,
        "durationSec": duration,
        "whooshEnabled": whoosh,
        "cutTimes": cuts,
        "quietStretches": quiet,
    }
    out_path, report = assemble_from_payload(payload, work / "audio")

    if _stages6_enabled():
        from house_audio_master import master_assembled_voice

        mastered = work / "audio" / "house_voice_master_stage6.wav"
        master_report = master_assembled_voice(out_path, mastered)
        report = {**report, **master_report.to_dict()}
        out_path = mastered

    audio_reports = [
        {
            "takeId": "assembly",
            "stage4": report.get("stage4"),
            "stage5": report.get("stage5"),
            "stage6": report.get("stage6"),
            "whooshCount": report.get("whooshCount"),
            "masterIntegratedLufs": report.get("masterIntegratedLufs"),
            "masterTruePeakDb": report.get("masterTruePeakDb"),
            "ebur128PeakDb": report.get("ebur128PeakDb"),
            "ebur128Ok": report.get("ebur128Ok"),
            "notes": report.get("notes"),
        }
    ]
    return out_path, {"audioAssembly": report, "audioReports": audio_reports}


def _stages6_enabled() -> bool:
    import os

    raw = os.environ.get("HOUSE_AUDIO_STAGES_6", "1").strip().lower()
    preset = os.environ.get("SOSHL_HOUSE_AUDIO_PRESET", "").strip().lower()
    if preset in ("v1", "soshl_house_voice_v1"):
        return False
    return raw not in ("0", "false", "off")