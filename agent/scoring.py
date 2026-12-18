from typing import Any, Dict, List, Optional, Union


def _is_eligible(code: str, baseline: Optional[Union[Dict[str, Any], List[str]]]) -> bool:
    if baseline is None:
        return True

    if isinstance(baseline, list):
        return code in baseline

    if isinstance(baseline, dict):
        if "failed_checks" in baseline and isinstance(baseline["failed_checks"], list):
            return code in baseline["failed_checks"]
        checks_map = baseline.get("checks")
        if isinstance(checks_map, dict) and code in checks_map:
            return checks_map[code] is False
        if code in baseline:
            return baseline[code] is False

    return True


def compute_score(
    results: List[Dict[str, Any]],
    baseline: Optional[Union[Dict[str, Any], List[str]]] = None,
) -> int:
    total = 0
    for item in results:
        if not item.get("passed"):
            continue

        code = item.get("check_code") or item.get("code") or ""
        eligible = item.get("eligible")
        if eligible is None:
            eligible = _is_eligible(code, baseline)

        if not eligible:
            continue

        points = item.get("points", 0)
        try:
            total += max(0, int(points))
        except (TypeError, ValueError):
            continue

    return total
