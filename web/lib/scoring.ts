export interface ScoreResultItem {
  check_code: string;
  passed: boolean;
  points: number;
  eligible?: boolean;
}

export type BaselineSnapshot =
  | Record<string, boolean>
  | {
      checks?: Record<string, boolean>;
      failed_checks?: string[];
    }
  | string[]
  | null
  | undefined;

export function isCheckEligibleFromBaseline(
  checkCode: string,
  baseline: BaselineSnapshot
): boolean {
  if (!baseline) return true;

  if (Array.isArray(baseline)) {
    return baseline.includes(checkCode);
  }

  if (typeof baseline === 'object') {
    if ('failed_checks' in baseline && Array.isArray(baseline.failed_checks)) {
      return baseline.failed_checks.includes(checkCode);
    }
    if ('checks' in baseline && baseline.checks && typeof baseline.checks === 'object') {
      if (checkCode in baseline.checks) {
        return baseline.checks[checkCode] === false;
      }
      return true;
    }
    if (checkCode in baseline) {
      return (baseline as Record<string, unknown>)[checkCode] === false;
    }
  }

  return true;
}

export function computeScore(
  results: ScoreResultItem[],
  baseline: BaselineSnapshot
): number {
  let total = 0;
  for (const item of results) {
    if (!item.passed) continue;
    const eligible =
      item.eligible !== undefined
        ? item.eligible
        : isCheckEligibleFromBaseline(item.check_code, baseline);
    if (eligible) {
      total += Math.max(0, Math.floor(item.points || 0));
    }
  }
  return total;
}
