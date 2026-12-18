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


import os
def run(ctx: Dict[str, Any]) -> Dict[str, Any]:
    mock_modes = ctx.get("mock_modes", {})
    prof = resolve_path(ctx, "etc/profile")
    bashrc = resolve_path(ctx, "etc/bash.bashrc")
    histcontrol = False
    for f in (prof, bashrc):
        if f.is_file():
            for raw in f.read_text(encoding="utf-8", errors="ignore").splitlines():
                line = raw.strip()
                if line and not line.startswith("#") and "HISTCONTROL" in line:
                    histcontrol = True
    hist_file = resolve_path(ctx, "root/.bash_history")
    mode_ok = True
    if hist_file.is_file():
        mode = mock_modes[str(hist_file)] if str(hist_file) in mock_modes else os.stat(hist_file).st_mode
        mode_ok = (mode & 0o777) == 0o600
    return {"passed": histcontrol and mode_ok, "evidence": {"HISTCONTROL": histcontrol, "history_mode_600": mode_ok}}
