# SentinelForge Architecture

## System Overview

```
+-----------------------+          HTTPS (HMAC + Nonce)          +-------------------------+          +-------------------+
|   Ubuntu Target VM    | -------------------------------------> |  Next.js 14 Web Portal  | -------> |     Supabase      |
|                       |                                        |                         |          |                   |
|  - agent/main.py      |   /api/v1/clock, /state, /snapshot     |  - /api/v1/* (Agent)    |          |  - PostgreSQL     |
|  - agent/kiosk.py     |   /api/v1/score, /heartbeat            |  - /api/admin/*         |          |  - Realtime       |
|  - agent/checks/*     |                                        |  - / (Leaderboard)      |          |  - leaderboard    |
+-----------------------+                                        |  - /admin (Console)     |          +-------------------+
         |                                                       +-------------------------+
         v
  localhost:9090 (Kiosk Companion UI)
```

## Scoring Cycle

Each polling interval (`poll_interval`, default 5s), `agent/main.py` runs:

1. **Clock Sync**: `GET /api/v1/clock` computes RTT-adjusted offset between VM local time and server time.
2. **State Fetch**: `GET /api/v1/state` (HMAC-signed + nonce) retrieves session `status`, `difficulty`, and `remaining_time`.
3. **Baseline Snapshot (once on first `running`)**: Runs all checks, captures system + check state via `baseline.snapshot()`, and sends `POST /api/v1/snapshot`.
4. **Check Execution**: `runner.run_all(checks, ctx)` executes all loaded checks in read-only mode.
5. **Sign & Send Score**: `AgentClient.post("/api/v1/score", ...)` signs the payload with HMAC-SHA256 + UUIDv4 nonce + timestamp. Failed network requests are queued in `~/.sentinel-forge/queue/` for store-and-forward retry.
6. **Heartbeat**: `POST /api/v1/heartbeat` updates `participants.last_seen`.

## Check Contract

Each check resides in `agent/checks/<code>/`:

- `manifest.yaml`: metadata (`code`, `title`, `description`, `difficulty`, `tier`, `points`, `hint_basic`, `order_index`).
- `check.py`: exposes `run(ctx) -> dict` returning:
  ```python
  {"passed": bool, "evidence": dict}
  ```
- Checks must be strictly **read-only** and safe against missing files or permission errors.

## Anti-Cheat Mechanisms

- **Baseline Snapshot**: Recorded when the session starts (`POST /api/v1/snapshot`).
- **Eligibility (`eligible`)**: Only checks that **failed at START** are eligible for points (`computeScore`). Checks already passing at baseline are marked `eligible = false`.
- **Nonce Anti-Replay**: Every signed request carries a unique `X-Nonce` inserted into the `nonces` table; duplicate nonces are rejected with HTTP `409`.
- **HMAC Verification**: Payloads are verified server-side using `crypto.timingSafeEqual` against `AGENT_HMAC_SECRET`.
