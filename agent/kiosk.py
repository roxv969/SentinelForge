import argparse
import json
import os
import socket
import sys
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict, Optional

import requests
import yaml

STATE_DIR = Path.home() / ".sentinel-forge"
SESSION_FILE = STATE_DIR / "session.json"

KIOSK_HTML = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SentinelForge Companion</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      background: #020617;
      color: #e2e8f0;
      padding: 24px;
    }
    .container { max-width: 820px; margin: 0 auto; }
    .header {
      display: flex; align-items: center; justify-content: space-between;
      border-bottom: 1px solid #1e293b; padding-bottom: 16px; margin-bottom: 24px;
    }
    .title { font-size: 20px; font-weight: 700; color: #fff; margin: 0; }
    .subtitle { font-size: 12px; color: #94a3b8; margin: 4px 0 0; }
    .badge {
      font-size: 12px; padding: 4px 10px; border-radius: 999px;
      background: rgba(16, 185, 129, 0.15); color: #6ee7b7;
      border: 1px solid rgba(16, 185, 129, 0.3);
    }
    .card {
      background: #0f172a; border: 1px solid #1e293b;
      border-radius: 12px; padding: 20px; margin-bottom: 16px;
    }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 16px; }
    .stat-label { font-size: 11px; text-transform: uppercase; color: #94a3b8; }
    .stat-val { font-size: 24px; font-weight: 700; color: #22d3ee; margin-top: 4px; font-family: monospace; }
    label { display: block; font-size: 12px; color: #cbd5e1; margin-bottom: 6px; }
    input {
      width: 100%; padding: 10px 12px; border-radius: 8px;
      border: 1px solid #334155; background: #020617; color: #fff;
      margin-bottom: 14px; font-size: 14px;
    }
    button {
      background: #0891b2; color: #fff; border: none; border-radius: 8px;
      padding: 10px 18px; font-size: 14px; font-weight: 600; cursor: pointer;
    }
    button:hover { background: #06b6d4; }
    .err { color: #f87171; font-size: 13px; margin-bottom: 12px; }
    .check-row {
      display: flex; justify-content: space-between; align-items: center;
      padding: 10px 12px; border-radius: 8px; background: #020617;
      border: 1px solid #1e293b; margin-bottom: 8px; font-size: 13px;
    }
    .pass { color: #34d399; font-weight: 600; }
    .fail { color: #fb7185; font-weight: 600; }
    .hidden { display: none; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div>
        <h1 class="title">SentinelForge Companion</h1>
        <p class="subtitle">Defend the box, not just capture the flag.</p>
      </div>
      <span id="status-badge" class="badge">Connecting...</span>
    </div>

    <div id="register-view" class="card hidden">
      <h2 style="margin-top:0;font-size:16px;">Participant Registration</h2>
      <form id="register-form">
        <label>Participant / Team Name</label>
        <input id="reg-name" type="text" required placeholder="e.g. BlueTeam-01" />
        <label>Session Code</label>
        <input id="reg-code" type="text" required placeholder="e.g. A1B2C3" />
        <label>VM ID</label>
        <input id="reg-vm" type="text" required />
        <div id="reg-err" class="err"></div>
        <button type="submit">Register VM</button>
      </form>
    </div>

    <div id="dashboard-view" class="hidden">
      <div class="grid">
        <div class="card">
          <div class="stat-label">Live Score</div>
          <div id="dash-score" class="stat-val">0</div>
        </div>
        <div class="card">
          <div class="stat-label">Remaining Time</div>
          <div id="dash-time" class="stat-val">--:--</div>
        </div>
        <div class="card">
          <div class="stat-label">Participant</div>
          <div id="dash-name" class="stat-val" style="font-size:16px;color:#fff;">-</div>
        </div>
      </div>

      <div class="card">
        <h3 style="margin-top:0;font-size:15px;">Hardening Checklist</h3>
        <div id="checklist"></div>
      </div>
    </div>
  </div>

  <script>
    function fmtTime(sec) {
      if (sec === null || sec === undefined) return '--:--';
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    }

    async function pollState() {
      try {
        const res = await fetch('/api/state', { cache: 'no-store' });
        const data = await res.json();
        document.getElementById('status-badge').textContent = data.status || 'ready';

        if (!data.registered) {
          document.getElementById('register-view').classList.remove('hidden');
          document.getElementById('dashboard-view').classList.add('hidden');
          const vmInput = document.getElementById('reg-vm');
          if (!vmInput.value && data.default_vm_id) vmInput.value = data.default_vm_id;
          return;
        }

        document.getElementById('register-view').classList.add('hidden');
        document.getElementById('dashboard-view').classList.remove('hidden');
        document.getElementById('dash-score').textContent = data.score ?? 0;
        document.getElementById('dash-time').textContent = fmtTime(data.remaining_time);
        document.getElementById('dash-name').textContent = data.name || data.participant_id;

        const list = document.getElementById('checklist');
        const checks = data.checks || [];
        if (checks.length === 0) {
          list.innerHTML = '<div style="color:#94a3b8;font-size:13px;">Waiting for check evaluation...</div>';
        } else {
          list.innerHTML = checks.map(c =>
            `<div class="check-row">
              <span><strong>${c.code}</strong> — ${c.title || ''}</span>
              <span class="${c.passed ? 'pass' : 'fail'}">${c.passed ? 'PASSED' : 'FAILED'}</span>
            </div>`
          ).join('');
        }
      } catch (e) {
        document.getElementById('status-badge').textContent = 'Offline';
      }
    }

    document.getElementById('register-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = document.getElementById('reg-err');
      errEl.textContent = '';
      const payload = {
        name: document.getElementById('reg-name').value.trim(),
        session_code: document.getElementById('reg-code').value.trim(),
        vm_id: document.getElementById('reg-vm').value.trim(),
      };
      const res = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        errEl.textContent = data.error || 'Registration failed';
        return;
      }
      pollState();
    });

    pollState();
    setInterval(pollState, 3000);
  </script>
</body>
</html>
"""


def _load_config() -> Dict[str, Any]:
    base_dir = Path(__file__).resolve().parent
    for name in ("config.yaml", "config.example.yaml"):
        p = base_dir / name
        if p.exists():
            return yaml.safe_load(p.read_text(encoding="utf-8")) or {}
    return {}


def _load_session() -> Optional[Dict[str, Any]]:
    if not SESSION_FILE.exists():
        return None
    try:
        return json.loads(SESSION_FILE.read_text(encoding="utf-8"))
    except Exception:
        return None


def _save_session(data: Dict[str, Any]) -> None:
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    SESSION_FILE.write_text(json.dumps(data, indent=2), encoding="utf-8")


def _default_vm_id() -> str:
    machine_id = Path("/etc/machine-id")
    if machine_id.is_file():
        val = machine_id.read_text(encoding="utf-8", errors="ignore").strip()
        if val:
            return val[:16]
    return socket.gethostname()


def _make_handler(config: Dict[str, Any]):
    portal_url = str(config.get("portal_url", "http://localhost:3000")).rstrip("/")

    class KioskHandler(BaseHTTPRequestHandler):
        def log_message(self, format: str, *args: Any) -> None:
            return

        def _send_json(self, status: int, payload: Dict[str, Any]) -> None:
            body = json.dumps(payload).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self) -> None:
            if self.path == "/" or self.path.startswith("/?"):
                body = KIOSK_HTML.encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return

            if self.path == "/api/state":
                session = _load_session()
                if not session or not session.get("participant_id"):
                    self._send_json(
                        200,
                        {
                            "registered": False,
                            "status": "unregistered",
                            "default_vm_id": _default_vm_id(),
                        },
                    )
                    return

                self._send_json(
                    200,
                    {
                        "registered": True,
                        "participant_id": session.get("participant_id"),
                        "name": session.get("name"),
                        "score": session.get("score", 0),
                        "remaining_time": session.get("remaining_time"),
                        "status": session.get("session_status", "running"),
                        "difficulty": session.get("difficulty", "medium"),
                        "checks": session.get("checks", []),
                    },
                )
                return

            self._send_json(404, {"error": "Not found"})

        def do_POST(self) -> None:
            if self.path != "/api/register":
                self._send_json(404, {"error": "Not found"})
                return

            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length) if length > 0 else b"{}"
            try:
                body = json.loads(raw.decode("utf-8"))
            except Exception:
                self._send_json(400, {"error": "Invalid JSON"})
                return

            try:
                resp = requests.post(
                    f"{portal_url}/api/v1/register",
                    json=body,
                    timeout=10,
                )
                data = resp.json()
                if not resp.ok:
                    self._send_json(resp.status_code, data)
                    return

                session_state = data.get("session_state", {})
                _save_session(
                    {
                        "participant_id": data["participant_id"],
                        "agent_token": data["agent_token"],
                        "name": body.get("name"),
                        "vm_id": body.get("vm_id"),
                        "session_status": session_state.get("status", "running"),
                        "difficulty": session_state.get("difficulty", "medium"),
                        "remaining_time": session_state.get("remaining_time"),
                        "score": 0,
                        "checks": [],
                    }
                )
                self._send_json(200, {"ok": True, "participant_id": data["participant_id"]})
            except Exception as exc:
                self._send_json(502, {"error": f"Portal unreachable: {exc}"})

    return KioskHandler


def _open_window_loop(url: str, stop_event: threading.Event) -> None:
    try:
        import webview  # type: ignore
    except ImportError:
        webbrowser.open(url)
        while not stop_event.is_set():
            time.sleep(1.0)
        return

    while not stop_event.is_set():
        try:
            webview.create_window(
                "SentinelForge Companion",
                url,
                width=960,
                height=700,
                fullscreen=False,
            )
            webview.start()
        except Exception:
            webbrowser.open(url)
            break
        if not stop_event.is_set():
            time.sleep(2.0)


def main() -> None:
    parser = argparse.ArgumentParser(description="SentinelForge Kiosk UI")
    parser.add_argument("--port", type=int, default=None)
    parser.add_argument("--headless", action="store_true")
    args = parser.parse_args()

    config = _load_config()
    port = args.port or int(config.get("kiosk_port", 9090))
    server = ThreadingHTTPServer(("127.0.0.1", port), _make_handler(config))

    server_thread = threading.Thread(target=server.serve_forever, daemon=True)
    server_thread.start()

    url = f"http://127.0.0.1:{port}"
    stop_event = threading.Event()

    try:
        if args.headless or (sys.platform.startswith("linux") and not os.environ.get("DISPLAY")):
            while True:
                time.sleep(1.0)
        else:
            _open_window_loop(url, stop_event)
    except KeyboardInterrupt:
        pass
    finally:
        stop_event.set()
        server.shutdown()


if __name__ == "__main__":
    main()
