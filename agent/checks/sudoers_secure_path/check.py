import re
from pathlib import Path
from typing import Any, Dict, List


def _resolve_path(ctx: Dict[str, Any], rel: str) -> Path:
    fs_root = ctx.get("fs_root")
    if fs_root:
        return Path(fs_root) / rel.lstrip("/")
    return Path("/") / rel.lstrip("/")


def run(ctx: Dict[str, Any]) -> Dict[str, Any]:
    files: List[Path] = [_resolve_path(ctx, "etc/sudoers")]
    sudoers_d = _resolve_path(ctx, "etc/sudoers.d")
    if sudoers_d.is_dir():
        files.extend(sorted(p for p in sudoers_d.iterdir() if p.is_file()))

    matched_path = None
    matched_value = None

    for path in files:
        if not path.is_file():
            continue
        try:
            content = path.read_text(encoding="utf-8", errors="ignore")
        except PermissionError:
            continue
        for raw_line in content.splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#"):
                continue
            m = re.search(r"Defaults\s+.*secure_path\s*=\s*\"?([^\s\"]+)\"?", line)
            if m:
                matched_path = str(path)
                matched_value = m.group(1)

    return {
        "passed": bool(matched_value),
        "evidence": {
            "path": matched_path or str(files[0]),
            "secure_path": matched_value,
        },
    }
