import type { Env } from './types';
import { getLicense, putLicense } from './utils/kv';
import { isValidLicenseFormat } from './utils/crypto';

export interface VerifyLicenseResponse {
  valid: boolean;
  plan?: string;
  expiry?: string;
  devices_used?: number;
  max_devices?: number;
  reason?: string;
}

export async function handleVerifyLicense(
  request: Request,
  env: Env
): Promise<Response> {
  const url = new URL(request.url);
  const key = (url.searchParams.get('key') || '').trim().toUpperCase();
  const deviceId = (
    url.searchParams.get('device_id') ||
    request.headers.get('X-Device-Fingerprint') ||
    'unknown-device'
  ).trim();

  if (!key || !isValidLicenseFormat(key)) {
    return jsonResponse({ valid: false, reason: 'INVALID_FORMAT' }, 400);
  }

  const record = await getLicense(env, key);
  if (!record) {
    return jsonResponse({ valid: false, reason: 'NOT_FOUND' }, 404);
  }

  if (record.status !== 'active') {
    return jsonResponse(
      { valid: false, reason: `LICENSE_${record.status.toUpperCase()}` },
      403
    );
  }

  if (new Date(record.expiry).getTime() < Date.now()) {
    return jsonResponse({ valid: false, reason: 'EXPIRED' }, 403);
  }

  const maxDevices = parseInt(env.MAX_DEVICES_PER_KEY || '3', 10);
  const fingerprints = record.device_fingerprints || [];

  if (!fingerprints.includes(deviceId)) {
    if (fingerprints.length >= maxDevices) {
      return jsonResponse(
        {
          valid: false,
          reason: 'DEVICE_LIMIT_REACHED',
          devices_used: fingerprints.length,
          max_devices: maxDevices,
        },
        403
      );
    }
    fingerprints.push(deviceId);
    record.device_fingerprints = fingerprints;
    record.updated_at = new Date().toISOString();
    await putLicense(env, record);
  }

  return jsonResponse({
    valid: true,
    plan: record.plan,
    expiry: record.expiry,
    devices_used: fingerprints.length,
    max_devices: maxDevices,
  });
}

function jsonResponse(data: VerifyLicenseResponse, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
