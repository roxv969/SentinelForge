from pathlib import Path
from typing import Any, Dict, List


def _resolve_path(ctx: Dict[str, Any], rel: str) -> Path:
    fs_root = ctx.get("fs_root")
    if fs_root:
        return Path(fs_root) / rel.lstrip("/")
    return Path("/") / rel.lstrip("/")


def _read_sshd_directives(ctx: Dict[str, Any], key: str) -> List[str]:
    values: List[str] = []
    files = [_resolve_path(ctx, "etc/ssh/sshd_config")]
    conf_dir = _resolve_path(ctx, "etc/ssh/sshd_config.d")
    if conf_dir.is_dir():
        files.extend(sorted(conf_dir.glob("*.conf")))

    for path in files:
        if not path.is_file():
            continue
        for raw_line in path.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#"):
                continue
            parts = line.split()
            if len(parts) >= 2 and parts[0].lower() == key.lower():
                values.append(parts[1].lower())
    return values


def run(ctx: Dict[str, Any]) -> Dict[str, Any]:
    config_path = _resolve_path(ctx, "etc/ssh/sshd_config")
    values = _read_sshd_directives(ctx, "PasswordAuthentication")
    effective = values[-1] if values else None
    passed = effective == "no"
    return {
        "passed": passed,
        "evidence": {
            "path": str(config_path),
            "directive": "PasswordAuthentication",
            "value": effective,
        },
    }
