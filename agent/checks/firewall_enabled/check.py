import subprocess
from pathlib import Path
from typing import Any, Dict, List


def _run_cmd(ctx: Dict[str, Any], cmd: List[str]) -> str:
    cmd_runner = ctx.get("cmd_runner")
    if callable(cmd_runner):
        return str(cmd_runner(cmd) or "")
    try:
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
        return (proc.stdout or "") + "\n" + (proc.stderr or "")
    except Exception:
        return ""


def _resolve_path(ctx: Dict[str, Any], rel: str) -> Path:
    fs_root = ctx.get("fs_root")
    if fs_root:
        return Path(fs_root) / rel.lstrip("/")
    return Path("/") / rel.lstrip("/")


def run(ctx: Dict[str, Any]) -> Dict[str, Any]:
    ufw_out = _run_cmd(ctx, ["ufw", "status"])
    if "status: active" in ufw_out.lower():
        return {
            "passed": True,
            "evidence": {"backend": "ufw", "output": ufw_out.strip()},
        }

    ufw_conf = _resolve_path(ctx, "etc/ufw/ufw.conf")
    if ufw_conf.is_file():
        content = ufw_conf.read_text(encoding="utf-8", errors="ignore")
        for line in content.splitlines():
            stripped = line.strip()
            if not stripped or stripped.startswith("#"):
                continue
            if stripped.upper() == "ENABLED=YES":
                return {
                    "passed": True,
                    "evidence": {"backend": "ufw.conf", "path": str(ufw_conf)},
                }

    ipt_out = _run_cmd(ctx, ["iptables", "-L", "-n"])
    rule_lines = [
        line.strip()
        for line in ipt_out.splitlines()
        if line.strip()
        and not line.startswith("Chain ")
        and not line.startswith("target ")
    ]
    if rule_lines:
        return {
            "passed": True,
            "evidence": {"backend": "iptables", "rule_count": len(rule_lines)},
        }

    return {
        "passed": False,
        "evidence": {"backend": "none", "ufw_status": ufw_out.strip()},
    }
