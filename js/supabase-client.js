/**
 * KiLat Pro — Supabase Anonymous Sync Client (IndexedDB <-> Supabase)
 * Conflict resolution: last-write-wins. Files are NEVER uploaded; metadata only.
 */
export class KiLatSupabaseSync {
  constructor(supabaseUrl, anonKey, licenseKey) {
    this.url = supabaseUrl?.replace(/\/$/, '') || '';
    this.anonKey = anonKey || '';
    this.licenseKey = licenseKey || '';
  }

  isConfigured() {
    return Boolean(this.url && this.anonKey && this.licenseKey);
  }

  async syncTable(table, localRecords = []) {
    if (!this.isConfigured() || !navigator.onLine) {
      return { synced: false, offline: !navigator.onLine, records: localRecords };
    }

    const headers = {
      apikey: this.anonKey,
      Authorization: `Bearer ${this.anonKey}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=representation',
    };

    const payload = localRecords.map((rec) => ({
      ...rec,
      license_key: this.licenseKey,
      updated_at: rec.updated_at || new Date().toISOString(),
    }));

    const res = await fetch(`${this.url}/rest/v1/${table}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      throw new Error(`Supabase sync failed for ${table}: ${res.status}`);
    }
    const merged = await res.json();
    return { synced: true, offline: false, records: merged };
  }
}
