import type { Env } from '../types';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

/**
 * Fixed-window rate limiter backed by Cloudflare KV.
 */
export async function checkRateLimit(
  env: Env,
  identifier: string,
  limit = 60,
  windowSeconds = 60
): Promise<RateLimitResult> {
  const nowSec = Math.floor(Date.now() / 1000);
  const windowId = Math.floor(nowSec / windowSeconds);
  const kvKey = `ratelimit:${identifier}:${windowId}`;
  const resetAt = (windowId + 1) * windowSeconds;

  const currentRaw = await env.KILAT_KV.get(kvKey);
  const current = currentRaw ? parseInt(currentRaw, 10) : 0;

  if (current >= limit) {
    return { allowed: false, remaining: 0, resetAt };
  }

  await env.KILAT_KV.put(kvKey, String(current + 1), {
    expirationTtl: windowSeconds + 10,
  });

  return {
    allowed: true,
    remaining: Math.max(0, limit - (current + 1)),
    resetAt,
  };
}
