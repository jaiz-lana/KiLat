import { describe, it, expect, beforeEach } from 'vitest';
import worker from '../src/index';
import type { Env, LicenseRecord } from '../src/types';
import { generateLicenseKey, isValidLicenseFormat } from '../src/utils/crypto';
import { checkAndIncrementUsage } from '../src/usage-tracker';

function createMockKV(): KVNamespace {
  const store = new Map<string, string>();
  return {
    get: async (key: string) => store.get(key) ?? null,
    put: async (key: string, value: string) => {
      store.set(key, value);
    },
    delete: async (key: string) => {
      store.delete(key);
    },
    list: async () => ({ keys: [], list_complete: true, cacheStatus: null }),
    getWithMetadata: async (key: string) => ({
      value: store.get(key) ?? null,
      metadata: null,
      cacheStatus: null,
    }),
  } as unknown as KVNamespace;
}

describe('KiLat Pro Worker', () => {
  let env: Env;

  beforeEach(() => {
    env = {
      KILAT_KV: createMockKV(),
      ALLOWED_ORIGIN: '*',
      FAIR_USE_MONTHLY_LIMIT_PERSONAL: '5',
      FAIR_USE_MONTHLY_LIMIT_TEAM: '50',
      MAX_DEVICES_PER_KEY: '3',
    };
  });

  it('generates and validates license key format', () => {
    const key = generateLicenseKey('P');
    expect(isValidLicenseFormat(key)).toBe(true);
    expect(isValidLicenseFormat('INVALID-KEY')).toBe(false);
  });

  it('returns health check', async () => {
    const req = new Request('https://api.kilat.app/health');
    const res = await worker.fetch(req, env);
    expect(res.status).toBe(200);
    const data = await res.json<{ ok: boolean }>();
    expect(data.ok).toBe(true);
  });

  it('verifies active license and enforces 3-device limit', async () => {
    const key = generateLicenseKey('P');
    const record: LicenseRecord = {
      key,
      status: 'active',
      plan: 'personal',
      expiry: new Date(Date.now() + 86400_000).toISOString(),
      device_fingerprints: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    await env.KILAT_KV.put(`license:${key}`, JSON.stringify(record));

    for (const dev of ['dev-1', 'dev-2', 'dev-3']) {
      const res = await worker.fetch(
        new Request(`https://api.kilat.app/verify-license?key=${key}&device_id=${dev}`),
        env
      );
      expect(res.status).toBe(200);
      const body = await res.json<{ valid: boolean }>();
      expect(body.valid).toBe(true);
    }

    const res4 = await worker.fetch(
      new Request(`https://api.kilat.app/verify-license?key=${key}&device_id=dev-4`),
      env
    );
    expect(res4.status).toBe(403);
    const body4 = await res4.json<{ valid: boolean; reason: string }>();
    expect(body4.valid).toBe(false);
    expect(body4.reason).toBe('DEVICE_LIMIT_REACHED');
  });

  it('tracks fair-use usage and triggers warning at 80%', async () => {
    const key = generateLicenseKey('P');
    for (let i = 1; i <= 4; i++) {
      const check = await checkAndIncrementUsage(env, key, 'personal');
      expect(check.allowed).toBe(true);
      expect(check.warning).toBe(i === 4); // 4/5 = 80%
    }
    const check5 = await checkAndIncrementUsage(env, key, 'personal');
    expect(check5.allowed).toBe(true);

    const check6 = await checkAndIncrementUsage(env, key, 'personal');
    expect(check6.allowed).toBe(false);
  });

  it('handles stripe checkout.session.completed idempotently', async () => {
    const key = generateLicenseKey('P');
    const event = {
      id: 'evt_test_123',
      type: 'checkout.session.completed',
      data: {
        object: {
          customer: 'cus_123',
          subscription: 'sub_123',
          metadata: { license_key: key, plan: 'personal' },
        },
      },
    };

    const req1 = new Request('https://api.kilat.app/stripe-webhook', {
      method: 'POST',
      body: JSON.stringify(event),
    });
    const res1 = await worker.fetch(req1, env);
    expect(res1.status).toBe(200);

    const req2 = new Request('https://api.kilat.app/stripe-webhook', {
      method: 'POST',
      body: JSON.stringify(event),
    });
    const res2 = await worker.fetch(req2, env);
    const body2 = await res2.json<{ duplicate?: boolean }>();
    expect(body2.duplicate).toBe(true);
  });
});
