import type { Env, LicenseRecord, UsageRecord } from '../types';

export async function getLicense(env: Env, key: string): Promise<LicenseRecord | null> {
  const raw = await env.KILAT_KV.get(`license:${key}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as LicenseRecord;
  } catch {
    return null;
  }
}

export async function putLicense(env: Env, record: LicenseRecord): Promise<void> {
  await env.KILAT_KV.put(`license:${record.key}`, JSON.stringify(record));
}

export async function getUsage(env: Env, key: string): Promise<UsageRecord | null> {
  const raw = await env.KILAT_KV.get(`usage:${key}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UsageRecord;
  } catch {
    return null;
  }
}

export async function putUsage(env: Env, key: string, usage: UsageRecord): Promise<void> {
  await env.KILAT_KV.put(`usage:${key}`, JSON.stringify(usage));
}

export async function isIdempotentProcessed(env: Env, eventId: string): Promise<boolean> {
  const val = await env.KILAT_KV.get(`stripe_evt:${eventId}`);
  return val !== null;
}

export async function markIdempotentProcessed(env: Env, eventId: string): Promise<void> {
  // Keep idempotency record for 7 days
  await env.KILAT_KV.put(`stripe_evt:${eventId}`, '1', { expirationTtl: 60 * 60 * 24 * 7 });
}
