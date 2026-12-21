"""RNNoise model dir resolution."""
from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

import house_rnnoise as hr


class TestHouseRnnoise(unittest.TestCase):
    def test_resolve_prefers_manifest_models_dir(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            manifest = Path(tmp) / "rnnoise_models.json"
            manifest.write_text(
                json.dumps({"modelsDir": "/opt/cntnt/rnnoise-models"}),
                encoding="utf-8",
            )
            with unittest.mock.patch.object(
                hr,
                "_MANIFEST_CANDIDATES",
                (manifest,),
            ):
                self.assertEqual(
                    hr.resolve_rnnoise_models_dir(),
                    "/opt/cntnt/rnnoise-models",
                )

    def test_weights_ready_requires_both_models(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "bd.rnnn").write_text("x", encoding="utf-8")
            (root / "sh.rnnn").write_text("y", encoding="utf-8")
            self.assertTrue(hr.rnnoise_weights_ready(str(root)))
            (root / "sh.rnnn").unlink()
            self.assertFalse(hr.rnnoise_weights_ready(str(root)))


if __name__ == "__main__":
    unittest.main()