"""Per-shot ffmpeg decode + concat for house export."""
from __future__ import annotations

import logging
import subprocess
from pathlib import Path
from typing import Any

log = logging.getLogger(__name__)

from house_media_probe import run_ffprobe_json
from visual_look import COLOR_GRADE_FILTERS

WIDTH = 1080
HEIGHT = 1920
FPS = 30
PORTRAIT_VF_PREFIX = (
    f"scale={WIDTH}:{HEIGHT}:force_original_aspect_ratio=increase:out_range=tv,"
    f"crop={WIDTH}:{HEIGHT},fps={FPS}"
)

# Limited-range 8-bit 4:2:0 for QA (iPhone full-range yuvj420p → tv-range yuv420p).
LIMITED_YUV420P_FILTER = "scale=out_range=tv,format=yuv420p"

H264_LIMITED_RANGE_ARGS = ["-pix_fmt", "yuv420p", "-color_range", "tv"]


def _rotation_filter(rotation: int | float | None) -> str:
    if rotation is None:
        return ""
    try:
        raw = int(rotation)
    except (TypeError, ValueError):
        return ""
    if raw == -90:
        return "transpose=2,"
    deg = raw % 360
    if deg == 0:
        return ""
    if deg == 90:
        return "transpose=1,"
    if deg == 270:
        return "transpose=2,"
    if deg == 180:
        return "transpose=1,transpose=1,"
    return ""


def _clip_rotation(
    clip_id: str | None, file_hint: str | None, house: dict[str, Any]
) -> int | None:
    clips = (house.get("sources") or {}).get("clips") or []
    for row in clips:
        if not isinstance(row, dict):
            continue
        probe = row.get("mediaProbe") or {}
        if clip_id and row.get("id") == clip_id:
            return probe.get("rotation")
        fpath = row.get("file")
        if file_hint and fpath and (fpath == file_hint or fpath.endswith(file_hint)):
            return probe.get("rotation")
        if clip_id and isinstance(fpath, str) and clip_id in fpath:
            return probe.get("rotation")
    hook = house.get("hook") or {}
    if isinstance(hook, dict) and clip_id and hook.get("clip") == clip_id:
        for row in clips:
            if row.get("id") == clip_id or row.get("file") == hook.get("clip"):
                probe = row.get("mediaProbe") or {}
                return probe.get("rotation")
    return None


def _eq_filter(grade: dict[str, Any]) -> str:
    """Legacy numeric grade dict. Named presets go through _video_grade_filter."""
    c = grade.get("contrast", 1.08)
    s = grade.get("saturation", 1.1)
    g = grade.get("gamma", 0.97)
    parts = [f"eq=contrast={c}:saturation={s}:gamma={g}"]
    if grade.get("brightness") is not None:
        parts[0] += f":brightness={grade['brightness']}"
    return parts[0]


def _video_grade_filter(grade: dict[str, Any] | str | None) -> str:
    """Preset name, {colorGrade}, or legacy eq dict. Does not append yuv420p."""
    if isinstance(grade, str):
        return COLOR_GRADE_FILTERS.get(grade, COLOR_GRADE_FILTERS["natural"])
    if isinstance(grade, dict):
        named = grade.get("colorGrade")
        if isinstance(named, str) and named in COLOR_GRADE_FILTERS:
            return COLOR_GRADE_FILTERS[named]
        return _eq_filter(grade)
    return COLOR_GRADE_FILTERS["natural"]


def _probe_duration_sec(path: Path) -> float | None:
    try:
        raw = run_ffprobe_json(path)
        fmt = raw.get("format") or {}
        d = fmt.get("duration")
        if d is None:
            return None
        val = float(d)
        return val if val > 0.05 else None
    except (OSError, ValueError, TypeError, subprocess.CalledProcessError):
        return None


def _clamp_seek_and_span(
    ss: float, source_t: float, input_path: Path
) -> tuple[float, float]:
    dur = _probe_duration_sec(input_path)
    if dur is None:
        return ss, source_t
    ss = max(0.0, ss)
    source_t = max(0.05, source_t)
    # Bogus EOF seeks from failed probes: restart from head when near tail.
    if ss >= dur - 0.05:
        ss = 0.0
    if ss + source_t > dur:
        ss = max(0.0, dur - source_t)
    source_t = min(source_t, max(0.05, dur - ss))
    return ss, source_t


def _clip_path(
    clip_id: str | None,
    file_hint: str | None,
    local: dict[str, Path],
) -> Path | None:
    if clip_id and clip_id in local:
        return local[clip_id]
    if file_hint and file_hint in local:
        return local[file_hint]
    if file_hint:
        base = Path(file_hint).name
        for k, p in local.items():
            if str(k).endswith(base):
                return p
    return None


def render_shot_segment(
    shot: dict[str, Any],
    hook: dict[str, Any] | None,
    local_clips: dict[str, Path],
    body_grade: dict[str, Any] | str,
    out_path: Path,
    crf: int,
    preset: str,
    house: dict[str, Any] | None = None,
) -> None:
    t0 = float(shot.get("t0", 0))
    t1 = float(shot.get("t1", t0 + 1))
    dur = max(0.05, t1 - t0)
    stype = shot.get("type")
    clip_id = shot.get("clip")
    # A named color grade is the whole-timeline look. Legacy dicts still
    # let the hook carry its own stronger eq.
    grade: dict[str, Any] | str = body_grade
    ss = float(shot.get("ss", 0)) if stype != "hook" else 0.0
    speed = 1.0
    source_t = dur

    shot_idx = shot.get("_shot_idx")
    if stype == "hook" and hook:
        if not isinstance(body_grade, str):
            hook_grade = hook.get("grade")
            if isinstance(hook_grade, dict):
                grade = hook_grade
        ss = float(hook.get("in", 0))
        src_span = max(0.05, float(hook.get("out", ss + 1)) - ss)
        if hook.get("speed"):
            speed = max(1.0, float(hook["speed"]))
            source_t = dur * speed
        else:
            # Never slow-mo-stretch a short hook in/out span to fill a long shot slot.
            speed = 1.0
            source_t = min(dur, src_span)
        input_path = _clip_path(clip_id, hook.get("clip"), local_clips)
    elif stype == "sr":
        speed = float(shot.get("speed", 1))
        source_t = dur * abs(speed) if speed != 0 else dur
        input_path = _clip_path(clip_id, None, local_clips)
    else:
        speed = 1.0
        source_t = dur
        input_path = _clip_path(clip_id, None, local_clips)

    if not input_path or not input_path.is_file():
        raise FileNotFoundError(f"no local media for shot type={stype} clip={clip_id}")

    house_ctx = house if isinstance(house, dict) else {}
    rot = _rotation_filter(
        _clip_rotation(clip_id, str(input_path.name), house_ctx)
    )
    grade_vf = _video_grade_filter(grade)

    ss_in, source_t = _clamp_seek_and_span(max(0.0, ss), source_t, input_path)
    # HEVC .mov: coarse demuxer seek + filter trim (not a second -ss) keeps 30fps cadence.
    coarse = max(0.0, ss_in - 0.45)
    trim_start = ss_in - coarse
    trim_end = trim_start + max(0.05, source_t)
    trim_chain = f"trim=start={trim_start}:end={trim_end},setpts=PTS-STARTPTS"
    scale_crop_fps = (
        f"scale={WIDTH}:{HEIGHT}:force_original_aspect_ratio=increase:out_range=tv,"
        f"crop={WIDTH}:{HEIGHT},fps={FPS}"
    )
    speed_chain = (
        f",setpts=PTS/{speed}" if abs(speed - 1.0) > 1e-3 else ""
    )
    rot_prefix = rot if rot else ""
    vf = (
        f"{rot_prefix}{trim_chain}{speed_chain},{scale_crop_fps},"
        f"{grade_vf},{LIMITED_YUV420P_FILTER}"
    )
    log.info(
        "house_shot_render shot_idx=%s type=%s clip=%s t0=%.3f t1=%.3f "
        "ss_in=%.3f source_t=%.3f speed=%.3f vf=%s",
        shot_idx,
        stype,
        clip_id or (hook.get("clip") if hook else None),
        t0,
        t1,
        ss_in,
        source_t,
        speed,
        vf[:240],
    )
    cmd: list[str] = [
        "ffmpeg",
        "-y",
        "-fflags",
        "+genpts+discardcorrupt",
        "-probesize",
        "32M",
        "-analyzeduration",
        "32M",
    ]
    if coarse > 1e-3:
        cmd += ["-ss", str(coarse)]
    cmd += [
        "-i",
        str(input_path),
        "-vf",
        vf,
        "-an",
        "-c:v",
        "libx264",
        "-preset",
        preset,
        "-crf",
        str(crf),
        "-profile:v",
        "high",
        *H264_LIMITED_RANGE_ARGS,
        "-fps_mode",
        "cfr",
        "-r",
        str(FPS),
        str(out_path),
    ]
    subprocess.run(cmd, check=True)


def render_timeline_video(
    house: dict[str, Any],
    local_clips: dict[str, Path],
    body_grade: dict[str, Any] | str,
    duration_sec: float,
    work: Path,
    crf: int,
    preset: str,
) -> Path:
    shots = sorted(house.get("shots") or [], key=lambda s: float(s.get("t0", 0)))
    hook = house.get("hook")
    end_start = float((house.get("endCard") or {}).get("start", duration_sec))
    segments_dir = work / "segments"
    segments_dir.mkdir(parents=True, exist_ok=True)
    seg_paths: list[Path] = []
    cursor = 0.0

    for i, shot in enumerate(shots):
        t0 = float(shot.get("t0", 0))
        t1 = min(float(shot.get("t1", t0)), end_start)
        if t1 <= t0 + 0.02:
            continue
        if t0 > cursor + 0.02:
            gap = t0 - cursor
            gap_path = segments_dir / f"gap_{i}.mp4"
            _fill_gap_segment(
                gap,
                gap_path,
                local_clips,
                house if isinstance(house, dict) else {},
                body_grade,
                crf,
                preset,
                cursor,
            )
            seg_paths.append(gap_path)
        seg_path = segments_dir / f"shot_{i}.mp4"
        render_shot_segment(
            {**shot, "t0": t0, "t1": t1, "_shot_idx": i},
            hook if isinstance(hook, dict) else None,
            local_clips,
            body_grade,
            seg_path,
            crf,
            preset,
            house,
        )
        seg_paths.append(seg_path)
        cursor = t1

    if cursor < end_start - 0.02:
        _fill_gap_segment(
            end_start - cursor,
            segments_dir / "gap_tail.mp4",
            local_clips,
            house if isinstance(house, dict) else {},
            body_grade,
            crf,
            preset,
            cursor,
        )
        seg_paths.append(segments_dir / "gap_tail.mp4")
        cursor = end_start

    hold = float((house.get("endCard") or {}).get("hold", 0.87))
    if hold > 0.05:
        end_path = segments_dir / "end_hold.mp4"
        _ink_slate(hold, end_path, crf, preset, color="0x101012")
        seg_paths.append(end_path)

    concat_list = work / "video_concat_list.txt"
    concat_list.write_text(
        "\n".join(f"file '{p}'" for p in seg_paths) + "\n",
        encoding="utf-8",
    )
    out = work / "video_base.mp4"
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(concat_list),
            "-c",
            "copy",
            str(out),
        ],
        check=True,
    )
    return out


def _ink_slate(
    duration: float,
    out_path: Path,
    crf: int,
    preset: str,
    color: str = "0x10110E",
) -> None:
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-f",
            "lavfi",
            "-i",
            f"color=c={color}:s={WIDTH}x{HEIGHT}:d={duration}:r={FPS}",
            "-an",
            "-c:v",
            "libx264",
            "-preset",
            preset,
            "-crf",
            str(crf),
            "-profile:v",
            "high",
            *H264_LIMITED_RANGE_ARGS,
            str(out_path),
        ],
        check=True,
    )


def mux_av(
    video: Path,
    audio_wav: Path,
    out_mp4: Path,
    encode: dict[str, Any],
    duration_sec: float | None = None,
) -> None:
    audio_br = encode.get("audioBitrate", "256k")
    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        str(video),
        "-i",
        str(audio_wav),
        "-map",
        "0:v",
        "-map",
        "1:a",
        "-c:v",
        "copy",
        "-c:a",
        "aac",
        "-b:a",
        audio_br,
        "-ac",
        "2",
        "-ar",
        "48000",
        "-movflags",
        "+faststart",
    ]
    if duration_sec is not None and duration_sec > 0.05:
        cmd += ["-t", str(duration_sec)]
    else:
        cmd.append("-shortest")
    cmd.append(str(out_mp4))
    subprocess.run(cmd, check=True)


def _fill_gap_segment(
    duration: float,
    out_path: Path,
    local_clips: dict[str, Path],
    house: dict[str, Any],
    body_grade: dict[str, Any] | str,
    crf: int,
    preset: str,
    timeline_cursor: float,
) -> None:
    clips = (house.get("sources") or {}).get("clips") or []
    pool = [
        row
        for row in clips
        if isinstance(row, dict) and row.get("id") in local_clips
    ]
    if not pool:
        _ink_slate(duration, out_path, crf, preset)
        return
    usage: dict[str, float] = {}
    for row in house.get("shots") or []:
        if not isinstance(row, dict) or not row.get("clip"):
            continue
        cid = str(row["clip"])
        st0 = float(row.get("t0", 0))
        st1 = float(row.get("t1", st0))
        usage[cid] = usage.get(cid, 0.0) + max(0.0, st1 - st0)
    pick = min(
        pool,
        key=lambda row: usage.get(str(row.get("id")), 0.0),
    )
    clip_id = str(pick.get("id"))
    ss = (timeline_cursor * 0.7) % 2.5
    try:
        render_shot_segment(
            {
                "t0": 0,
                "t1": duration,
                "type": "vid",
                "clip": clip_id,
                "ss": ss,
            },
            None,
            local_clips,
            body_grade,
            out_path,
            crf,
            preset,
            house,
        )
    except (FileNotFoundError, subprocess.CalledProcessError):
        _ink_slate(duration, out_path, crf, preset)