import os
import stat
from pathlib import Path
from typing import Any, Dict, List


def _resolve_path(ctx: Dict[str, Any], rel: str) -> Path:
    fs_root = ctx.get("fs_root")
    if fs_root:
        return Path(fs_root) / rel.lstrip("/")
    return Path("/") / rel.lstrip("/")


def run(ctx: Dict[str, Any]) -> Dict[str, Any]:
    target_dirs = [_resolve_path(ctx, d) for d in ("etc", "usr", "var")]
    mock_modes: Dict[str, int] = ctx.get("mock_modes", {})
    found: List[str] = []

    for base in target_dirs:
        if not base.is_dir():
            continue
        for root, dirs, files in os.walk(base, followlinks=False):
            dirs[:] = [d for d in dirs if not os.path.islink(os.path.join(root, d))]
            for name in files:
                full_path = os.path.join(root, name)
                if os.path.islink(full_path):
                    continue
                if full_path in mock_modes:
                    mode = mock_modes[full_path]
                else:
                    try:
                        mode = os.stat(full_path, follow_symlinks=False).st_mode
                    except OSError:
                        continue
                if mode & stat.S_IWOTH:
                    found.append(full_path)
                    if len(found) >= 20:
                        break
            if len(found) >= 20:
                break

    return {
        "passed": len(found) == 0,
        "evidence": {
            "scanned": [str(d) for d in target_dirs],
            "world_writable_count": len(found),
            "sample": found[:10],
        },
    }
