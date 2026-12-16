export interface Env {
  KILAT_KV: KVNamespace;
  ALLOWED_ORIGIN: string;
  FAIR_USE_MONTHLY_LIMIT_PERSONAL: string;
  FAIR_USE_MONTHLY_LIMIT_TEAM: string;
  MAX_DEVICES_PER_KEY: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  CLOUDCONVERT_API_KEY?: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

export type PlanType = 'personal' | 'annual' | 'team' | 'enterprise';
export type LicenseStatus = 'active' | 'expired' | 'revoked' | 'past_due';

export interface LicenseRecord {
  key: string;
  status: LicenseStatus;
  plan: PlanType;
  expiry: string; // ISO 8601
  device_fingerprints: string[];
  stripe_customer_id?: string;
  stripe_subscription_id?: string;
  created_at: string;
  updated_at: string;
}

export interface UsageRecord {
  count: number;
  reset_at: string; // ISO 8601 (first day of next month)
  fair_use_warning: boolean;
}
