/**
 * KiLat Pro — Client-side License Gate, CloudConvert Proxy Caller & Offline-First Sync
 * Loaded conditionally without modifying index.html core logic.
 */
const KILAT_PRO_CONFIG = {
  workerBaseUrl: 'https://kilat-pro-worker.kilat-pro-id.workers.dev',
  cacheKey: 'kilat_pro_license_cache',
  licenseStorageKey: 'kilat_pro_license_key',
  deviceIdKey: 'kilat_pro_device_id',
  cacheTtlMs: 60 * 60 * 1000, // 1 hour
};

function getDeviceId() {
  let id = localStorage.getItem(KILAT_PRO_CONFIG.deviceIdKey);
  if (!id) {
    id = 'dev-' + (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2));
    localStorage.setItem(KILAT_PRO_CONFIG.deviceIdKey, id);
  }
  return id;
}

export const KiLatPro = {
  getStoredKey() {
    return (localStorage.getItem(KILAT_PRO_CONFIG.licenseStorageKey) || '').trim().toUpperCase();
  },

  setStoredKey(key) {
    localStorage.setItem(KILAT_PRO_CONFIG.licenseStorageKey, key.trim().toUpperCase());
    localStorage.removeItem(KILAT_PRO_CONFIG.cacheKey);
  },

  clearLicense() {
    localStorage.removeItem(KILAT_PRO_CONFIG.licenseStorageKey);
    localStorage.removeItem(KILAT_PRO_CONFIG.cacheKey);
  },

  async verifyLicense(key = this.getStoredKey(), forceRefresh = false) {
    if (!key) return { valid: false, reason: 'NO_KEY' };

    if (!forceRefresh) {
      try {
        const cached = JSON.parse(localStorage.getItem(KILAT_PRO_CONFIG.cacheKey) || 'null');
        if (cached && cached.key === key && Date.now() - cached.ts < KILAT_PRO_CONFIG.cacheTtlMs) {
          return cached.result;
        }
      } catch {
        // Ignore malformed cache
      }
    }

    if (!navigator.onLine) {
      // Offline-first graceful degradation: trust unexpired cached state if available
      try {
        const cached = JSON.parse(localStorage.getItem(KILAT_PRO_CONFIG.cacheKey) || 'null');
        if (cached && cached.key === key && cached.result?.valid) {
          return { ...cached.result, offline: true };
        }
      } catch {
        // Ignore
      }
      return { valid: false, reason: 'OFFLINE' };
    }

    const url = `${KILAT_PRO_CONFIG.workerBaseUrl}/verify-license?key=${encodeURIComponent(key)}&device_id=${encodeURIComponent(getDeviceId())}`;
    const res = await fetch(url, { method: 'GET' });
    const result = await res.json();

    localStorage.setItem(
      KILAT_PRO_CONFIG.cacheKey,
      JSON.stringify({ key, ts: Date.now(), result })
    );
    return result;
  },

  async isPro() {
    const res = await this.verifyLicense();
    return Boolean(res && res.valid);
  },

  async convertBankPdfToExcel(file, bankCode = 'bca') {
    const key = this.getStoredKey();
    if (!key) throw new Error('License key required for Bank PDF -> Excel');

    const res = await fetch(`${KILAT_PRO_CONFIG.workerBaseUrl}/proxy-cloudconvert`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-License-Key': key,
      },
      body: JSON.stringify({
        template: bankCode,
        filename: file?.name || 'rekening-koran.pdf',
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `CloudConvert proxy failed (${res.status})`);
    }
    return res.json();
  },
};

if (typeof window !== 'undefined') {
  window.KiLatPro = KiLatPro;
}
