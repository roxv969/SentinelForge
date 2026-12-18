import importlib.util
from dataclasses import dataclass
from pathlib import Path
from types import ModuleType
from typing import Any, Callable, Dict, List, Optional, Union

import yaml


@dataclass
class Check:
    code: str
    manifest: Dict[str, Any]
    module: ModuleType
    run: Callable[[Dict[str, Any]], Dict[str, Any]]

    @property
    def order_index(self) -> int:
        try:
            return int(self.manifest.get("order_index", 0))
        except (TypeError, ValueError):
            return 0

    @property
    def points(self) -> int:
        try:
            return int(self.manifest.get("points", 0))
        except (TypeError, ValueError):
            return 0


def load_check(check_dir: Union[str, Path]) -> Check:
    path = Path(check_dir)
    manifest_path = path / "manifest.yaml"
    script_path = path / "check.py"

    if not manifest_path.exists():
        raise FileNotFoundError(f"Missing manifest.yaml in {path}")
    if not script_path.exists():
        raise FileNotFoundError(f"Missing check.py in {path}")

    manifest = yaml.safe_load(manifest_path.read_text(encoding="utf-8")) or {}
    code = str(manifest.get("code") or path.name)

    spec = importlib.util.spec_from_file_location(
        f"agent_checks_{code}", str(script_path)
    )
    if spec is None or spec.loader is None:
        raise ImportError(f"Cannot load check module from {script_path}")

    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)

    run_fn = getattr(module, "run", None)
    if not callable(run_fn):
        raise AttributeError(f"Check {code} has no callable run(ctx)")

    return Check(code=code, manifest=manifest, module=module, run=run_fn)


def list_checks(checks_dir: Optional[Union[str, Path]] = None) -> List[Check]:
    base = Path(checks_dir) if checks_dir else Path(__file__).resolve().parent
    if not base.exists() or not base.is_dir():
        return []

    checks: List[Check] = []
    for entry in base.iterdir():
        if not entry.is_dir() or entry.name.startswith((".", "_")):
            continue
        if (entry / "manifest.yaml").exists() and (entry / "check.py").exists():
            checks.append(load_check(entry))

    checks.sort(key=lambda c: c.order_index)
    return checks
