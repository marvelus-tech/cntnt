"""Download house recipe sources into a job workdir."""
from __future__ import annotations

import urllib.request
from pathlib import Path
from typing import Any


def _download_https_blob(url: str, dest: Path, token: str | None = None) -> None:
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "cntnt-house-export/1", "Accept": "*/*"},
        method="GET",
    )
    if token and "blob.vercel-storage.com" in url:
        req.add_header("Authorization", f"Bearer {token}")
    with urllib.request.urlopen(req, timeout=120) as resp:
        dest.write_bytes(resp.read())


def recipe_source_urls(recipe: dict[str, Any]) -> dict[str, str]:
    """Logical path or clip id → HTTPS URL."""
    urls: dict[str, str] = {}
    mapping = recipe.get("houseSourceUrls") or {}
    if isinstance(mapping, dict):
        for k, v in mapping.items():
            if isinstance(k, str) and isinstance(v, str) and v.startswith("https://"):
                urls[k] = v
    vs = recipe.get("videoSource") or {}
    if isinstance(vs, dict):
        u = vs.get("url")
        if isinstance(u, str) and u.startswith("https://"):
            urls["__primaryVideo__"] = u
    house = recipe.get("houseProject") or {}
    for row in (house.get("sources") or {}).get("clips") or []:
        if not isinstance(row, dict):
            continue
        cid = str(row.get("id") or "")
        fpath = str(row.get("file") or "")
        if cid and fpath and fpath in urls:
            urls[cid] = urls[fpath]
        elif cid and fpath:
            base = fpath.split("/")[-1]
            for key, url in list(urls.items()):
                if key.endswith(base) and base:
                    urls[cid] = url
                    break
    for row in (house.get("sources") or {}).get("voice") or []:
        if not isinstance(row, dict):
            continue
        take_id = str(row.get("id") or "")
        wav = row.get("extractWavUrl")
        if take_id and isinstance(wav, str) and wav.startswith("https://"):
            urls[f"voice:{take_id}:wav"] = wav
        fpath = row.get("file")
        if take_id and isinstance(fpath, str):
            blob = urls.get(fpath)
            if blob:
                urls[f"voice:{take_id}:src"] = blob
    return urls


def resolve_clip_url(
    clip_id: str | None,
    file_path: str | None,
    urls: dict[str, str],
) -> str | None:
    if file_path and file_path in urls:
        return urls[file_path]
    if clip_id and clip_id in urls:
        return urls[clip_id]
    base = (file_path or "").split("/")[-1]
    for key, url in urls.items():
        if key.endswith(base) and base:
            return url
    return urls.get("__primaryVideo__")


def materialize_clips(
    recipe: dict[str, Any],
    work: Path,
    token: str | None,
) -> dict[str, Path]:
    """Returns clip id and file path → local path."""
    urls = recipe_source_urls(recipe)
    house = recipe.get("houseProject") or {}
    out: dict[str, Path] = {}
    clips = (house.get("sources") or {}).get("clips") or []
    for row in clips:
        if not isinstance(row, dict):
            continue
        cid = str(row.get("id") or "")
        fpath = str(row.get("file") or cid)
        url = resolve_clip_url(cid, fpath, urls)
        if not url:
            continue
        ext = Path(fpath).suffix or ".mp4"
        dest = work / "src" / f"{cid or Path(fpath).stem}{ext}"
        dest.parent.mkdir(parents=True, exist_ok=True)
        if not dest.is_file():
            _download_https_blob(url, dest, token)
        out[cid] = dest
        out[fpath] = dest
    hook = house.get("hook") or {}
    if isinstance(hook, dict):
        hclip = hook.get("clip")
        if isinstance(hclip, str):
            url = resolve_clip_url(None, hclip, urls)
            if url:
                dest = work / "src" / f"hook_{Path(hclip).name}"
                dest.parent.mkdir(parents=True, exist_ok=True)
                if not dest.is_file():
                    _download_https_blob(url, dest, token)
                out[hclip] = dest
    return out