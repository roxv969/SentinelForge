# Hardening Checks Reference

SentinelForge supports 50 checks across 4 difficulty tiers (`easy`, `medium`, `hard`, `fitcom`).

## Implemented Checks (1–10)

| # | Code | Title | Tier | Points |
|---|------|-------|------|--------|
| 1 | `ssh_root_login` | SSH root login disabled | easy | 10 |
| 2 | `ssh_password_auth` | SSH password authentication disabled | easy | 10 |
| 3 | `firewall_enabled` | Host firewall enabled | easy | 10 |
| 4 | `rogue_user_removed` | Rogue user removed | easy | 10 |
| 5 | `sudoers_secure_path` | Sudoers secure_path configured | easy | 10 |
| 6 | `world_writable_files` | No world-writable files in system dirs | easy | 10 |
| 7 | `ssh_port_changed` | SSH default port changed | medium | 20 |
| 8 | `cron_clean` | No suspicious cron jobs | medium | 20 |
| 9 | `suid_clean` | No unauthorized SUID binaries in user/temp dirs | medium | 20 |
| 10 | `sysctl_hardening` | Kernel sysctl hardening applied | medium | 20 |

## Planned Checks (11–50)

| # | Code | Placeholder Title | Tier | Points |
|---|------|-------------------|------|--------|
| 11 | `CHK-011` | SSH MaxAuthTries restricted | medium | 20 |
| 12 | `CHK-012` | SSH empty passwords disabled | medium | 20 |
| 13 | `CHK-013` | Password minimum length policy | medium | 20 |
| 14 | `CHK-014` | Password aging configured | medium | 20 |
| 15 | `CHK-015` | Account lockout policy (faillock) | medium | 20 |
| 16 | `CHK-016` | Root account locked for direct console | medium | 20 |
| 17 | `CHK-017` | Unnecessary listening services disabled | medium | 20 |
| 18 | `CHK-018` | Telnet service removed | medium | 20 |
| 19 | `CHK-019` | FTP / vsftpd disabled or secured | medium | 20 |
| 20 | `CHK-020` | Unattended security upgrades enabled | medium | 20 |
| 21 | `CHK-021` | Auditd daemon active | medium | 20 |
| 22 | `CHK-022` | Rsyslog service active | medium | 20 |
| 23 | `CHK-023` | /etc/shadow permissions 0640 or stricter | medium | 20 |
| 24 | `CHK-024` | /etc/passwd permissions 0644 | medium | 20 |
| 25 | `CHK-025` | /etc/group permissions 0644 | medium | 20 |
| 26 | `CHK-026` | Core dumps restricted | medium | 20 |
| 27 | `CHK-027` | ICMP redirects disabled | medium | 20 |
| 28 | `CHK-028` | SYN cookies enabled | medium | 20 |
| 29 | `CHK-029` | Source routing disabled | medium | 20 |
| 30 | `CHK-030` | Reverse path filtering enabled | medium | 20 |
| 31 | `CHK-031` | AppArmor enforcing profiles | hard | 30 |
| 32 | `CHK-032` | Fail2ban active for SSH | hard | 30 |
| 33 | `CHK-033` | AIDE file integrity initialized | hard | 30 |
| 34 | `CHK-034` | /tmp mounted with noexec,nosuid,nodev | hard | 30 |
| 35 | `CHK-035` | /dev/shm mounted with noexec,nosuid,nodev | hard | 30 |
| 36 | `CHK-036` | Kernel module loading restricted | hard | 30 |
| 37 | `CHK-037` | USB storage kernel module disabled | hard | 30 |
| 38 | `CHK-038` | Unauthorized SSH authorized_keys removed | hard | 30 |
| 39 | `CHK-039` | Sudoers NOPASSWD entries removed | hard | 30 |
| 40 | `CHK-040` | Systemd service hardening (ProtectSystem) | hard | 30 |
| 41 | `CHK-041` | Reverse shell processes absent | fitcom | 50 |
| 42 | `CHK-042` | Hidden LD_PRELOAD hijacking removed | fitcom | 50 |
| 43 | `CHK-043` | PAM backdoor modules removed | fitcom | 50 |
| 44 | `CHK-044` | Malicious systemd timers removed | fitcom | 50 |
| 45 | `CHK-045` | Rogue DNS /etc/hosts entries cleaned | fitcom | 50 |
| 46 | `CHK-046` | Unauthorized Docker/container socket locked | fitcom | 50 |
| 47 | `CHK-047` | Compromised binary integrity verified | fitcom | 50 |
| 48 | `CHK-048` | Kernel ptrace scope restricted | fitcom | 50 |
| 49 | `CHK-049` | eBPF unprivileged access disabled | fitcom | 50 |
| 50 | `CHK-050` | Persistence scripts in /etc/rc.local removed | fitcom | 50 |

## Adding a New Check

1. Create a folder `agent/checks/<code>/`.
2. Add `manifest.yaml` and `check.py` (with `def run(ctx) -> dict`).
3. Add unit tests in `tests/test_checks.py` using `fs_root` mocks.

### `manifest.yaml` Format

```yaml
code: example_check
title: "Human-readable check title"
description: "What this check verifies"
difficulty: easy # easy | medium | hard | expert
tier: easy       # easy | medium | hard | fitcom
points: 10
hint_basic: "Optional hint for participants"
order_index: 11
```
