import re
from pathlib import Path
from typing import Any, Dict, List

SUSPICIOUS_PATTERNS = [
    re.compile(r"\bnc\b|\bncat\b", re.IGNORECASE),
    re.compile(r"/dev/tcp/", re.IGNORECASE),
    re.compile(r"bash\s+-i", re.IGNORECASE),
    re.compile(r"(curl|wget)\s+.*\|\s*(sh|bash)", re.IGNORECASE),
    re.compile(r"(python|perl|php)\s+.*-[ce]\s+", re.IGNORECASE),
    re.compile(r"backdoor|xmrig|reverse_shell", re.IGNORECASE),
]


def _resolve_path(ctx: Dict[str, Any], rel: str) -> Path:
    fs_root = ctx.get("fs_root")
    if fs_root:
        return Path(fs_root) / rel.lstrip("/")
    return Path("/") / rel.lstrip("/")


def run(ctx: Dict[str, Any]) -> Dict[str, Any]:
    files: List[Path] = [_resolve_path(ctx, "etc/crontab")]
    for rel_dir in ("etc/cron.d", "var/spool/cron/crontabs"):
        d = _resolve_path(ctx, rel_dir)
        if d.is_dir():
            files.extend(sorted(p for p in d.iterdir() if p.is_file()))

    findings: List[Dict[str, str]] = []
    for path in files:
        if not path.is_file():
            continue
        try:
            lines = path.read_text(encoding="utf-8", errors="ignore").splitlines()
        except PermissionError:
            continue
        for raw_line in lines:
            line = raw_line.strip()
            if not line or line.startswith("#"):
                continue
            for pat in SUSPICIOUS_PATTERNS:
                if pat.search(line):
                    findings.append({"path": str(path), "line": line})
                    break

    return {
        "passed": len(findings) == 0,
        "evidence": {
            "suspicious_count": len(findings),
            "findings": findings[:10],
        },
    }
