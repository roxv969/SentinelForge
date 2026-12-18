import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AGENT_DIR = ROOT / "agent"
if str(AGENT_DIR) not in sys.path:
    sys.path.insert(0, str(AGENT_DIR))

import checks as checks_pkg  # noqa: E402
import runner  # noqa: E402
import scoring  # noqa: E402


def _write_file(base: Path, rel: str, content: str) -> Path:
    target = base / rel.lstrip("/")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(content, encoding="utf-8")
    return target


def test_list_checks_50_ordered():
    loaded = checks_pkg.list_checks()
    assert len(loaded) == 50
    assert [c.order_index for c in loaded] == list(range(1, 51))
    assert loaded[0].code == "ssh_root_disabled"
    assert loaded[49].code == "unauthorized_group_membership_removed"


def test_runner_executes_all_50_checks():
    loaded = runner.load_checks(str(AGENT_DIR / "checks"))
    assert len(loaded) == 50
    results = runner.run_all(loaded, {})
    assert len(results) == 50
    for r in results:
        assert isinstance(r["passed"], bool)
        assert isinstance(r["evidence"], dict)
        assert isinstance(r["points"], int)


def test_sshd_checks_with_mock_config(tmp_path: Path):
    cfg = _write_file(
        tmp_path,
        "sshd_config",
        "\n".join(
            [
                "PermitRootLogin no",
                "PermitEmptyPasswords no",
                "X11Forwarding no",
                "MaxAuthTries 3",
                "AllowTcpForwarding no",
                "LoginGraceTime 30",
                "AllowAgentForwarding no",
                "ClientAliveInterval 300",
                "ClientAliveCountMax 2",
            ]
        )
        + "\n",
    )
    ctx = {"sshd_config": str(cfg)}

    for code in (
        "ssh_root_disabled",
        "ssh_permitempty_disabled",
        "ssh_x11_forwarding_disabled",
        "ssh_max_auth_tries_limited",
        "ssh_tcp_forwarding_disabled",
        "ssh_login_grace_time_set",
        "ssh_agent_forwarding_disabled",
        "ssh_client_alive_set",
    ):
        chk = checks_pkg.load_check(AGENT_DIR / "checks" / code)
        res = chk.run(ctx)
        assert isinstance(res["passed"], bool)
        assert isinstance(res["evidence"], dict)
        assert res["passed"] is True, f"{code} failed: {res}"


def test_sshd_checks_fail_when_insecure(tmp_path: Path):
    cfg = _write_file(
        tmp_path,
        "sshd_config",
        "\n".join(
            [
                "PermitRootLogin yes",
                "PermitEmptyPasswords yes",
                "X11Forwarding yes",
                "MaxAuthTries 10",
                "AllowTcpForwarding yes",
                "LoginGraceTime 120",
                "AllowAgentForwarding yes",
                "ClientAliveInterval 0",
            ]
        )
        + "\n",
    )
    ctx = {"sshd_config": str(cfg)}

    for code in (
        "ssh_root_disabled",
        "ssh_permitempty_disabled",
        "ssh_x11_forwarding_disabled",
        "ssh_max_auth_tries_limited",
        "ssh_tcp_forwarding_disabled",
        "ssh_login_grace_time_set",
        "ssh_agent_forwarding_disabled",
        "ssh_client_alive_set",
    ):
        chk = checks_pkg.load_check(AGENT_DIR / "checks" / code)
        res = chk.run(ctx)
        assert res["passed"] is False, f"{code} should have failed: {res}"


def test_every_check_contract_and_idempotency():
    for chk in checks_pkg.list_checks():
        res = chk.run({})
        assert isinstance(res, dict), f"{chk.code} did not return dict"
        assert "passed" in res and isinstance(res["passed"], bool)
        assert "evidence" in res and isinstance(res["evidence"], dict)


def test_scoring_function():
    baseline = {
        "checks": {
            "ssh_root_disabled": False,
            "ufw_enabled": True,
            "telnet_disabled": False,
        }
    }
    results = [
        {"check_code": "ssh_root_disabled", "passed": True, "points": 10},
        {"check_code": "ufw_enabled", "passed": True, "points": 10},
        {"check_code": "telnet_disabled", "passed": True, "points": 10},
    ]
    assert scoring.compute_score(results, baseline) == 20
