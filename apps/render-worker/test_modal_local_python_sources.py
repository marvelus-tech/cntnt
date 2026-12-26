"""Ensure Modal image bundles every local worker module imported at runtime."""
from __future__ import annotations

import ast
import re
import unittest
from pathlib import Path

_WORKER_DIR = Path(__file__).resolve().parent
_MODAL_APP = _WORKER_DIR / "modal_app.py"
_ADD_LOCAL_RE = re.compile(r'\.add_local_python_source\(\s*"([^"]+)"\s*\)')


def _local_module_names() -> set[str]:
    return {
        p.stem
        for p in _WORKER_DIR.glob("*.py")
        if p.name != "modal_app.py" and not p.name.startswith("test_")
    }


def _imports_in_file(path: Path) -> set[str]:
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    found: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                top = alias.name.split(".")[0]
                found.add(top)
        elif isinstance(node, ast.ImportFrom):
            if node.level != 0 or not node.module:
                continue
            top = node.module.split(".")[0]
            found.add(top)
    return found


def _required_local_modules() -> set[str]:
    """Transitive closure of sibling imports across worker modules (excl. tests)."""
    local = _local_module_names()
    modules = {name: _WORKER_DIR / f"{name}.py" for name in local}
    required: set[str] = set()
    pending = list(local)
    while pending:
        name = pending.pop()
        if name in required:
            continue
        path = modules.get(name)
        if path is None or not path.is_file():
            continue
        required.add(name)
        for imported in _imports_in_file(path):
            if imported in local and imported not in required:
                pending.append(imported)
    return required


def _bundled_module_names() -> set[str]:
    text = _MODAL_APP.read_text(encoding="utf-8")
    return set(_ADD_LOCAL_RE.findall(text))


class TestModalLocalPythonSources(unittest.TestCase):
    def test_modal_bundles_all_required_local_modules(self) -> None:
        required = _required_local_modules()
        bundled = _bundled_module_names()
        missing = sorted(required - bundled)
        self.assertEqual(
            missing,
            [],
            "add_local_python_source is missing: "
            + ", ".join(missing)
            + ". Update modal_app.py image definition.",
        )

    def test_no_duplicate_add_local_python_source_entries(self) -> None:
        text = _MODAL_APP.read_text(encoding="utf-8")
        names = _ADD_LOCAL_RE.findall(text)
        self.assertEqual(len(names), len(set(names)), f"duplicate bundles: {names}")


if __name__ == "__main__":
    unittest.main()