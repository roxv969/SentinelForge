import json
import os
import subprocess
import sys
import time
from pathlib import Path
from typing import Any, Dict, Optional

import yaml

import baseline
import clock
import runner
from agent_api import AgentClient

STATE_DIR = Path.home() / ".sentinel-forge"
SESSION_FILE = STATE_DIR / "session.json"


def load_config(config_path: Optional[Path] = None) -> Dict[str, Any]:
    base_dir = Path(__file__).resolve().parent
    candidates = [
        config_path,
        base_dir / "config.yaml",
        base_dir / "config.example.yaml",
    ]
    for path in candidates:
        if path and path.exists():
            return yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    return {}


def load_session() -> Optional[Dict[str, Any]]:
    if not SESSION_FILE.exists():
        return None
    try:
        data = json.loads(SESSION_FILE.read_text(encoding="utf-8"))
        if data.get("participant_id") and data.get("agent_token"):
            return data
    except Exception:
        return None
    return None


def save_session(data: Dict[str, Any]) -> None:
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    SESSION_FILE.write_text(json.dumps(data, indent=2), encoding="utf-8")


def launch_kiosk_and_wait(kiosk_port: int) -> Dict[str, Any]:
    kiosk_script = Path(__file__).resolve().parent / "kiosk.py"
    proc = subprocess.Popen(
        [sys.executable, str(kiosk_script), "--port", str(kiosk_port)],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        while True:
            session = load_session()
            if session:
                return session
            time.sleep(1.0)
    finally:
        if proc.poll() is None:
            proc.terminate()


def main() -> None:
    config = load_config()
    portal_url = str(config.get("portal_url", "http://localhost:3000"))
    hmac_secret = str(
        os.environ.get("AGENT_HMAC_SECRET")
        or config.get("agent_hmac_secret", "CHANGE_ME")
    )
    poll_interval = int(config.get("poll_interval", 5))
    kiosk_port = int(config.get("kiosk_port", 9090))

    checks_dir_cfg = str(config.get("checks_dir", "checks"))
    checks_dir = Path(checks_dir_cfg)
    if not checks_dir.is_absolute():
        checks_dir = Path(__file__).resolve().parent / checks_dir_cfg

    session = load_session()
    if not session:
        session = launch_kiosk_and_wait(kiosk_port)

    participant_id = session["participant_id"]
    agent_token = session["agent_token"]
    client = AgentClient(portal_url=portal_url, token=agent_token, secret=hmac_secret)
    checks = runner.load_checks(str(checks_dir))

    baseline_sent = bool(session.get("baseline_sent", False))
    baseline_snapshot: Dict[str, Any] = session.get("baseline_snapshot", {})

    while True:
        try:
            clock.sync(portal_url)
        except Exception:
            pass

        try:
            state = client.get("/api/v1/state")
        except Exception:
            time.sleep(poll_interval)
            continue

        if state.get("status") == "running":
            if not baseline_sent:
                init_ctx = runner.build_context({}, config)
                init_results = runner.run_all(checks, init_ctx)
                baseline_snapshot = baseline.snapshot(init_results)
                resp = client.post(
                    "/api/v1/snapshot",
                    {
                        "participant_id": participant_id,
                        "snapshot": baseline_snapshot,
                    },
                )
                if resp is not None:
                    baseline_sent = True
                    session["baseline_sent"] = True
                    session["baseline_snapshot"] = baseline_snapshot
                    save_session(session)

            ctx = runner.build_context(baseline_snapshot, config)
            results = runner.run_all(checks, ctx)
            client.post(
                "/api/v1/score",
                {
                    "participant_id": participant_id,
                    "results": [
                        {
                            "check_code": r["check_code"],
                            "passed": r["passed"],
                            "evidence": r["evidence"],
                        }
                        for r in results
                    ],
                },
            )

        client.post("/api/v1/heartbeat", {"participant_id": participant_id})
        time.sleep(poll_interval)


if __name__ == "__main__":
    main()
