import hashlib
import hmac
import json
import time
import uuid
from pathlib import Path
from typing import Any, Dict, Optional

import requests

import clock


class AgentClient:
    def __init__(
        self,
        portal_url: str,
        token: str,
        secret: str,
        queue_dir: Optional[Path] = None,
        timeout: float = 10.0,
    ) -> None:
        self.portal_url = portal_url.rstrip("/")
        self.token = token
        self.secret = secret
        self.timeout = timeout
        self.queue_dir = queue_dir or (Path.home() / ".sentinel-forge" / "queue")
        self.queue_dir.mkdir(parents=True, exist_ok=True)

    def sign_request(
        self, method: str, path: str, body: str = ""
    ) -> Dict[str, str]:
        nonce = str(uuid.uuid4())
        ts = str(int(clock.now()))
        payload = f"{method.upper()}{path}{body}{nonce}{ts}".encode("utf-8")
        sig = hmac.new(
            self.secret.encode("utf-8"),
            payload,
            hashlib.sha256,
        ).hexdigest()

        return {
            "Content-Type": "application/json",
            "X-Agent-Token": self.token,
            "X-Nonce": nonce,
            "X-Timestamp": ts,
            "X-Signature": sig,
        }

    def _request_with_retry(
        self,
        method: str,
        path: str,
        body_str: str = "",
        max_retries: int = 3,
    ) -> requests.Response:
        url = f"{self.portal_url}{path}"
        last_exc: Optional[Exception] = None

        for attempt in range(max_retries):
            headers = self.sign_request(method, path, body_str)
            try:
                resp = requests.request(
                    method=method.upper(),
                    url=url,
                    data=body_str if body_str else None,
                    headers=headers,
                    timeout=self.timeout,
                )
                if resp.status_code >= 500 and attempt < max_retries - 1:
                    time.sleep(0.5 * (2**attempt))
                    continue
                return resp
            except requests.RequestException as exc:
                last_exc = exc
                if attempt < max_retries - 1:
                    time.sleep(0.5 * (2**attempt))

        if last_exc:
            raise last_exc
        raise RuntimeError("Request failed after retries")

    def _enqueue(self, method: str, path: str, data: Optional[Dict[str, Any]]) -> None:
        item = {
            "method": method.upper(),
            "path": path,
            "json": data,
            "queued_at": time.time(),
        }
        filename = f"{int(time.time() * 1000)}_{uuid.uuid4().hex[:8]}.json"
        (self.queue_dir / filename).write_text(
            json.dumps(item), encoding="utf-8"
        )

    def flush_queue(self) -> int:
        sent = 0
        for file_path in sorted(self.queue_dir.glob("*.json")):
            try:
                item = json.loads(file_path.read_text(encoding="utf-8"))
                body_str = (
                    json.dumps(item["json"]) if item.get("json") is not None else ""
                )
                resp = self._request_with_retry(
                    item["method"], item["path"], body_str
                )
                if resp.status_code < 500:
                    file_path.unlink(missing_ok=True)
                    sent += 1
                else:
                    break
            except Exception:
                break
        return sent

    def get(self, path: str) -> Dict[str, Any]:
        resp = self._request_with_retry("GET", path, "")
        resp.raise_for_status()
        return resp.json()

    def post(
        self, path: str, json_data: Optional[Dict[str, Any]] = None
    ) -> Optional[Dict[str, Any]]:
        self.flush_queue()
        body_str = json.dumps(json_data) if json_data is not None else ""
        try:
            resp = self._request_with_retry("POST", path, body_str)
            resp.raise_for_status()
            return resp.json()
        except requests.RequestException:
            self._enqueue("POST", path, json_data)
            return None
