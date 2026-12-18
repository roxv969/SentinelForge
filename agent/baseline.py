import os
import platform
import socket
from typing import Any, Dict, List, Optional

import psutil


def _collect_system_state() -> Dict[str, Any]:
    users = []
    try:
        users = sorted({u.name for u in psutil.users()})
    except Exception:
        pass

    listening_ports = []
    try:
        for conn in psutil.net_connections(kind="inet"):
            if conn.status == psutil.CONN_LISTEN and conn.laddr:
                listening_ports.append(
                    {"ip": conn.laddr.ip, "port": conn.laddr.port}
                )
    except Exception:
        pass

    return {
        "hostname": socket.gethostname(),
        "os": platform.system(),
        "release": platform.release(),
        "machine": platform.machine(),
        "uid": os.getuid() if hasattr(os, "getuid") else None,
        "users": users,
        "listening_ports": sorted(
            listening_ports, key=lambda x: (x["port"], x["ip"])
        ),
    }


def snapshot(check_results: Optional[List[Dict[str, Any]]] = None) -> Dict[str, Any]:
    checks_map: Dict[str, bool] = {}
    failed_checks: List[str] = []

    if check_results:
        for item in check_results:
            code = item.get("check_code") or item.get("code")
            if not code:
                continue
            passed = bool(item.get("passed", False))
            checks_map[code] = passed
            if not passed:
                failed_checks.append(code)

    return {
        "system": _collect_system_state(),
        "checks": checks_map,
        "failed_checks": failed_checks,
    }


def compare(current: Dict[str, Any], baseline: Dict[str, Any]) -> List[Dict[str, Any]]:
    diffs: List[Dict[str, Any]] = []
    all_keys = sorted(set(current.keys()) | set(baseline.keys()))

    for key in all_keys:
        cur_val = current.get(key)
        base_val = baseline.get(key)
        if isinstance(cur_val, dict) and isinstance(base_val, dict):
            nested = compare(cur_val, base_val)
            for item in nested:
                diffs.append(
                    {
                        "key": f"{key}.{item['key']}",
                        "baseline": item["baseline"],
                        "current": item["current"],
                    }
                )
        elif cur_val != base_val:
            diffs.append(
                {
                    "key": key,
                    "baseline": base_val,
                    "current": cur_val,
                }
            )

    return diffs
