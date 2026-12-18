from pathlib import Path
from typing import Any, Dict, Optional


def _resolve_path(ctx: Dict[str, Any], rel: str) -> Path:
    fs_root = ctx.get("fs_root")
    if fs_root:
        return Path(fs_root) / rel.lstrip("/")
    return Path("/") / rel.lstrip("/")


def _read_sysctl_conf(ctx: Dict[str, Any]) -> Dict[str, str]:
    values: Dict[str, str] = {}
    files = [_resolve_path(ctx, "etc/sysctl.conf")]
    sysctl_d = _resolve_path(ctx, "etc/sysctl.d")
    if sysctl_d.is_dir():
        files.extend(sorted(sysctl_d.glob("*.conf")))

    for path in files:
        if not path.is_file():
            continue
        for raw_line in path.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            values[k.strip()] = v.strip()
    return values


def _get_sysctl_value(ctx: Dict[str, Any], key: str, proc_rel: str) -> Optional[str]:
    proc_file = _resolve_path(ctx, proc_rel)
    if proc_file.is_file():
        return proc_file.read_text(encoding="utf-8", errors="ignore").strip()
    conf_vals = _read_sysctl_conf(ctx)
    return conf_vals.get(key)


def run(ctx: Dict[str, Any]) -> Dict[str, Any]:
    ip_forward = _get_sysctl_value(
        ctx, "net.ipv4.ip_forward", "proc/sys/net/ipv4/ip_forward"
    )
    aslr = _get_sysctl_value(
        ctx, "kernel.randomize_va_space", "proc/sys/kernel/randomize_va_space"
    )

    passed = ip_forward == "0" and aslr == "2"
    return {
        "passed": passed,
        "evidence": {
            "net.ipv4.ip_forward": ip_forward,
            "kernel.randomize_va_space": aslr,
        },
    }
