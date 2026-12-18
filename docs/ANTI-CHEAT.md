# Anti-Cheat Design

SentinelForge enforces integrity across scoring, telemetry, and participant status.

## 1. Baseline Snapshot Mechanism

When a session transitions to `running`, the agent evaluates all checks before the participant makes changes and submits `POST /api/v1/snapshot`. This snapshot is stored in `participants.baseline_snapshot`.

## 2. Pre-Fix Loophole & `eligible` Logic

If a check was already passing at baseline (e.g., due to image drift or pre-hardening), awarding points for it would inflate scores without actual remediation.

- Every row in `participant_checks` stores `eligible boolean`.
- `eligible` is `true` **only if** the check failed at START (`baseline.checks[code] === false`).
- `computeScore()` / `compute_score()` skips any check where `eligible === false`.

## 3. HMAC Signing & Nonce Replay Protection

- Every agent request includes `X-Agent-Token`, `X-Nonce`, and `X-Signature`.
- Signatures are verified server-side with `crypto.timingSafeEqual`.
- Each `nonce` is inserted into `nonces` (`nonce` primary key). Duplicate nonces trigger a unique constraint violation (`23505`) and return `409 Conflict`, blocking replay attacks.
- Expired nonces are purged via `cleanup_expired_nonces()`.

## 4. Disqualification Flow

Admins can disqualify a participant from `/admin`:
- Sets `participants.status = 'disqualified'`.
- `/api/v1/score` rejects submissions from disqualified participants (`403 Forbidden`).
- Public leaderboard (`/`) displays a red `DIDISKUALIFIKASI` badge with strikethrough styling.
- Every action is recorded in `event_logs`.
