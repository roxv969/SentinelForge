import importlib.util
import platform
from dataclasses import dataclass
from pathlib import Path
from types import ModuleType
from typing import Any, Callable, Dict, List, Optional

import yaml


@dataclass
class Check:
    code: str
    manifest: Dict[str, Any]
    module: ModuleType
    run: Callable[[Dict[str, Any]], Any]

    @property
    def points(self) -> int:
        try:
            return int(self.manifest.get("points", 0))
        except (TypeError, ValueError):
            return 0


def _load_module(name: str, file_path: Path) -> ModuleType:
    spec = importlib.util.spec_from_file_location(name, str(file_path))
    if spec is None or spec.loader is None:
        raise ImportError(f"Cannot load module from {file_path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def load_checks(checks_dir: str) -> List[Check]:
    base = Path(checks_dir)
    if not base.exists() or not base.is_dir():
        return []

    checks: List[Check] = []

    for entry in sorted(base.iterdir()):
        if entry.name.startswith(".") or entry.name.startswith("_"):
            continue

        if entry.is_dir():
            manifest_path = entry / "manifest.yaml"
            script_path = entry / "check.py"
            if not script_path.exists():
                continue
            manifest: Dict[str, Any] = {}
            if manifest_path.exists():
                manifest = yaml.safe_load(manifest_path.read_text(encoding="utf-8")) or {}
            mod = _load_module(f"sf_check_{entry.name}", script_path)
            run_fn = getattr(mod, "run", None)
            if not callable(run_fn):
                continue
            code = str(manifest.get("code") or getattr(mod, "CODE", entry.name))
            checks.append(Check(code=code, manifest=manifest, module=mod, run=run_fn))

        elif entry.is_file() and entry.suffix == ".py":
            mod = _load_module(f"sf_check_{entry.stem}", entry)
            run_fn = getattr(mod, "run", None)
            if not callable(run_fn):
                continue
            manifest = dict(getattr(mod, "MANIFEST", {}) or {})
            code = str(manifest.get("code") or getattr(mod, "CODE", entry.stem))
            checks.append(Check(code=code, manifest=manifest, module=mod, run=run_fn))

    return checks


def build_context(
    baseline_snapshot: Optional[Dict[str, Any]] = None,
    config: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    return {
        "os": {
            "system": platform.system(),
            "release": platform.release(),
            "version": platform.version(),
            "machine": platform.machine(),
        },
        "baseline_snapshot": baseline_snapshot or {},
        "config": config or {},
    }


def _normalize_result(code: str, points: int, raw: Any) -> Dict[str, Any]:
    if isinstance(raw, tuple) and len(raw) >= 2:
        passed = bool(raw[0])
        evidence = raw[1] if isinstance(raw[1], dict) else {"detail": raw[1]}
    elif isinstance(raw, dict):
        passed = bool(raw.get("passed", False))
        evidence = raw.get("evidence")
        if evidence is None:
            evidence = {k: v for k, v in raw.items() if k != "passed"}
    else:
        passed = bool(raw)
        evidence = {}

    return {
        "code": code,
        "check_code": code,
        "passed": passed,
        "evidence": evidence,
        "points": points,
    }


def run_all(checks: List[Check], ctx: Dict[str, Any]) -> List[Dict[str, Any]]:
    results: List[Dict[str, Any]] = []
    for check in checks:
        try:
            raw = check.run(ctx)
            results.append(_normalize_result(check.code, check.points, raw))
        except Exception as exc:
            results.append(
                {
                    "code": check.code,
                    "check_code": check.code,
                    "passed": False,
                    "evidence": {"error": str(exc)},
                    "points": check.points,
                }
            )
    return results
