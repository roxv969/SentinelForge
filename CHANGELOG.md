# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-18

### Added

- Initial repository scaffold, licensing, and security/disclaimer docs.
- Supabase PostgreSQL schema (`db/schema.sql`), difficulty presets, 50-check seed, and `leaderboard` view.
- Next.js 14 App Router web portal with live public leaderboard, rate-limited admin console, CSV export, audit logs, and `/api/v1/*` HMAC-authenticated agent endpoints.
- Python 3.10+ core agent with clock skew correction, baseline snapshot, store-and-forward HMAC client, check runner, and scoring engine.
- 10 initial Ubuntu hardening checks (`ssh_root_login` through `sysctl_hardening`) with pytest unit tests.
- Idempotent VM vulnerability provisioning script (`image/build/provision.sh`), Kiosk companion UI (`agent/kiosk.py`), and systemd installer.
- Architecture, deployment, check reference, anti-cheat, and contribution documentation in `docs/`.
