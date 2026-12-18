# SentinelForge

> Defend the box, not just capture the flag.

SentinelForge is an open-source defensive hardening (blue-team) competition platform for Ubuntu VMs. Competitors receive intentionally weakened Ubuntu virtual machines, remediate misconfigurations and vulnerabilities, and earn live automated scores as their defensive posture improves.

## Key Features

- **50 Hardening Checks**: Comprehensive coverage across system, network, service, and access-control baselines.
- **4 Difficulty Tiers**: Structured progression across `Easy`, `Medium`, `Hard`, and `FITCOM` tiers.
- **Black-Box State Verification**: Evaluates actual running system state rather than superficial config file edits.
- **Anti-Cheat Baseline**: Detects tampering, spoofed service states, and unauthorized modifications.
- **HMAC-Signed Agent**: Python 3.10+ scoring agent authenticates telemetry payloads with HMAC signatures.
- **Live Leaderboard**: Real-time team standings powered by Next.js 14 (App Router) and Supabase.
- **Kiosk Companion App**: Dedicated local kiosk interface for competitor status and feedback.

## Quickstart

_Coming soon._

## Disclaimer

SentinelForge intentionally introduces vulnerabilities and insecure configurations into target VM images for training and competition purposes. Deploy target VMs and scoring infrastructure **only in isolated or air-gapped networks**. See [DISCLAIMER.md](DISCLAIMER.md) for full details.

## License

This project is licensed under the [MIT License](LICENSE).
