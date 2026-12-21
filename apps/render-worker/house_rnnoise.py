"""RNNoise model paths shared by Modal extract and house export audio."""
from __future__ import annotations

import json
import os
from pathlib import Path

DEFAULT_RNNOISE_MODELS_DIR = "/opt/cntnt/rnnoise-models"
_MANIFEST_CANDIDATES = (
    Path("/root/rnnoise_models.json"),
    Path(__file__).resolve().parent / "rnnoise_models.json",
)


def resolve_rnnoise_models_dir() -> str:
    env = os.environ.get("CNTNT_RNNOISE_MODELS_DIR", "").strip()
    if env:
        return env
    for manifest in _MANIFEST_CANDIDATES:
        if manifest.is_file():
            try:
                data = json.loads(manifest.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                continue
            models_dir = str(data.get("modelsDir", "")).strip()
            if models_dir:
                return models_dir
    return DEFAULT_RNNOISE_MODELS_DIR


def rnnoise_weights_ready(models_dir: str | None = None) -> bool:
    mdir = Path(models_dir or resolve_rnnoise_models_dir())
    return (mdir / "bd.rnnn").is_file() and (mdir / "sh.rnnn").is_file()