import time
from typing import Optional

import requests

_offset_seconds: float = 0.0


def sync(server_url: str, timeout: float = 5.0) -> float:
    global _offset_seconds
    url = f"{server_url.rstrip('/')}/api/v1/clock"
    t0 = time.time()
    resp = requests.get(url, timeout=timeout)
    t1 = time.time()
    resp.raise_for_status()
    data = resp.json()

    if "unix_ms" in data:
        server_time = float(data["unix_ms"]) / 1000.0
    elif "unix" in data:
        server_time = float(data["unix"])
    else:
        return _offset_seconds

    rtt_half = (t1 - t0) / 2.0
    local_mid = t0 + rtt_half
    _offset_seconds = server_time - local_mid
    return _offset_seconds


def now() -> float:
    return time.time() + _offset_seconds


def get_offset() -> float:
    return _offset_seconds


def reset(offset: Optional[float] = 0.0) -> None:
    global _offset_seconds
    _offset_seconds = float(offset or 0.0)
