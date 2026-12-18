from pathlib import Path
from typing import Any, Dict, List
import subprocess


def resolve_path(ctx: Dict[str, Any], rel: str) -> Path:
    fs_root = ctx.get("fs_root")
    if fs_root:
        return Path(fs_root) / rel.lstrip("/")
    return Path("/") / rel.lstrip("/")


def run_cmd(ctx: Dict[str, Any], cmd: List[str]) -> str:
    cmd_runner = ctx.get("cmd_runner")
    if callable(cmd_runner):
        return str(cmd_runner(cmd) or "")
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=5, check=False)
        return (proc.stdout or "") + "\n" + (proc.stderr or "")
    except Exception:
        return ""


def read_sshd_directives(ctx: Dict[str, Any], key: str) -> List[str]:
    values: List[str] = []
    files = [resolve_path(ctx, "etc/ssh/sshd_config")]
    conf_dir = resolve_path(ctx, "etc/ssh/sshd_config.d")
    if conf_dir.is_dir():
        files.extend(sorted(conf_dir.glob("*.conf")))
    for path in files:
        if not path.is_file():
            continue
        for raw in path.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = raw.strip()
            if not line or line.startswith("#"):
                continue
            parts = line.split(None, 1)
            if len(parts) == 2 and parts[0].lower() == key.lower():
                values.append(parts[1].strip())
    return values


def read_sysctl(ctx: Dict[str, Any], key: str, proc_rel: str):
    proc_file = resolve_path(ctx, proc_rel)
    if proc_file.is_file():
        return proc_file.read_text(encoding="utf-8", errors="ignore").strip()
    files = [resolve_path(ctx, "etc/sysctl.conf")]
    sysctl_d = resolve_path(ctx, "etc/sysctl.d")
    if sysctl_d.is_dir():
        files.extend(sorted(sysctl_d.glob("*.conf")))
    val = None
    for path in files:
        if not path.is_file():
            continue
        for raw in path.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            if k.strip() == key:
                val = v.strip()
    return val


def run(ctx: Dict[str, Any]) -> Dict[str, Any]:
    shadow = resolve_path(ctx, "etc/shadow")
    pam = resolve_path(ctx, "etc/pam.d/common-auth")
    empty_users = []
    if shadow.is_file():
        for line in shadow.read_text(encoding="utf-8", errors="ignore").splitlines():
            parts = line.split(":")
            if len(parts) >= 2 and parts[1] == "":
                empty_users.append(parts[0])
    has_nullok = False
    if pam.is_file():
        for raw in pam.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = raw.strip()
            if line and not line.startswith("#") and "nullok" in line:
                has_nullok = True
    passed = shadow.is_file() and len(empty_users) == 0 and not has_nullok
    return {"passed": passed, "evidence": {"empty_users": empty_users, "nullok": has_nullok}}
