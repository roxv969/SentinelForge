> **Check Curriculum Attribution:**
> The 50 hardening checks in `agent/checks/` and `db/seed/checks.sql`
> are aligned with [n0xnull/BlueForge](https://github.com/n0xnull/BlueForge)
> by Abil Khosim (NoxNull), MIT License. Re-implemented for SentinelForge.

# SentinelForge

> Defend the box, not just capture the flag.

SentinelForge is an open-source defensive hardening (blue-team) competition platform for Ubuntu VMs. Competitors receive intentionally weakened Ubuntu virtual machines, remediate misconfigurations and vulnerabilities, and earn live automated scores as their defensive posture improves.

Original project by Farros (`roxvv969`).

## Key Features

- **50-Check Architecture**: 10 implemented Ubuntu hardening checks + 40-check expansion framework across 4 difficulty tiers (`Easy` / `Medium` / `Hard` / `FITCOM`).
- **Black-Box State Verification**: Read-only Python 3.10+ checks inspect live system configuration and state.
- **Anti-Cheat Baseline**: Captures `baseline_snapshot` at session start so only checks that failed at start (`eligible=true`) award points.
- **HMAC-Signed Agent & Anti-Replay**: Requests signed with HMAC-SHA256 + UUIDv4 nonces, exponential backoff retries, and local store-and-forward queue.
- **Live Leaderboard & Admin Console**: Next.js 14 App Router + Tailwind CSS dark UI with Supabase Realtime, 5s/3s polling, CSV export, and audit logs.
- **Kiosk Companion App**: Non-locking local companion window (`localhost:9090`) for VM registration, live score, countdown, and checklist feedback.

## Repository Structure

```
sentinel-forge/
├── agent/                  # Python 3.10+ scoring agent, runner, kiosk UI
│   ├── checks/             # Hardening checks (manifest.yaml + check.py)
│   └── kiosk/              # Systemd & desktop shortcut installer
├── db/                     # Supabase PostgreSQL schema and seed SQL
│   └── seed/
├── docs/                   # Architecture, deployment, checks, anti-cheat docs
├── image/build/            # Target VM vulnerability provisioning script
├── tests/                  # Unit tests for checks, runner, and scoring
└── web/                    # Next.js 14 App Router portal & /api/v1/*
```

## Quickstart

1. **Database**: Run `db/schema.sql`, `db/seed/difficulties.sql`, and `db/seed/checks.sql` in Supabase SQL Editor.
2. **Web Portal**:
   ```bash
   cd web
   cp .env.example .env.local
   npm install && npm run dev
   ```
3. **Target VM & Agent** (inside an isolated lab network):
   ```bash
   sudo bash image/build/provision.sh
   cp agent/config.example.yaml agent/config.yaml
   sudo bash agent/kiosk/install-kiosk.sh
   ```

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the complete setup guide.

## Contributing

See [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) and [CONTRIBUTING.md](CONTRIBUTING.md) for check authoring guidelines and PR expectations.

## Disclaimer

SentinelForge intentionally introduces vulnerabilities into target VM images for training and competition purposes. Deploy target VMs **only in isolated or air-gapped networks**. See [DISCLAIMER.md](DISCLAIMER.md).

## License

MIT License — see [LICENSE](LICENSE).
