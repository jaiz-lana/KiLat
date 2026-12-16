import type { Env, PlanType, UsageRecord } from './types';
import { getUsage, putUsage } from './utils/kv';

export interface FairUseCheck {
  allowed: boolean;
  count: number;
  limit: number;
  percentage: number;
  warning: boolean;
  resetAt: string;
}

function getNextMonthReset(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString();
}

export function getPlanMonthlyLimit(env: Env, plan: PlanType): number {
  if (plan === 'team' || plan === 'enterprise') {
    return parseInt(env.FAIR_USE_MONTHLY_LIMIT_TEAM || '2000', 10);
  }
  return parseInt(env.FAIR_USE_MONTHLY_LIMIT_PERSONAL || '200', 10);
}

export async function checkAndIncrementUsage(
  env: Env,
  key: string,
  plan: PlanType
): Promise<FairUseCheck> {
  const limit = getPlanMonthlyLimit(env, plan);
  const nowIso = new Date().toISOString();
  let usage: UsageRecord | null = await getUsage(env, key);

  if (!usage || usage.reset_at <= nowIso) {
    usage = {
      count: 0,
      reset_at: getNextMonthReset(),
      fair_use_warning: false,
    };
  }

  if (usage.count >= limit) {
    return {
      allowed: false,
      count: usage.count,
      limit,
      percentage: 100,
      warning: true,
      resetAt: usage.reset_at,
    };
  }

  usage.count += 1;
  const percentage = Math.round((usage.count / limit) * 100);
  usage.fair_use_warning = percentage >= 80;
  await putUsage(env, key, usage);

  return {
    allowed: true,
    count: usage.count,
    limit,
    percentage,
    warning: usage.fair_use_warning,
    resetAt: usage.reset_at,
  };
}
