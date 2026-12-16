import type { Env, LicenseRecord, PlanType } from './types';
import {
  getLicense,
  putLicense,
  isIdempotentProcessed,
  markIdempotentProcessed,
} from './utils/kv';
import { generateLicenseKey, verifyStripeSignature } from './utils/crypto';

interface StripeEvent {
  id: string;
  type: string;
  data: {
    object: {
      id?: string;
      customer?: string;
      subscription?: string;
      status?: string;
      current_period_end?: number;
      metadata?: {
        license_key?: string;
        plan?: PlanType;
      };
    };
  };
}

export async function handleStripeWebhook(
  request: Request,
  env: Env
): Promise<Response> {
  const payload = await request.text();
  const sig = request.headers.get('Stripe-Signature');

  if (env.STRIPE_WEBHOOK_SECRET) {
    const valid = await verifyStripeSignature(payload, sig, env.STRIPE_WEBHOOK_SECRET);
    if (!valid) {
      return new Response(JSON.stringify({ error: 'Invalid Stripe signature' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  }

  let event: StripeEvent;
  try {
    event = JSON.parse(payload) as StripeEvent;
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), { status: 400 });
  }

  if (await isIdempotentProcessed(env, event.id)) {
    return new Response(JSON.stringify({ received: true, duplicate: true }), { status: 200 });
  }

  const obj = event.data.object;
  const nowIso = new Date().toISOString();

  if (event.type === 'checkout.session.completed') {
    const plan: PlanType = obj.metadata?.plan || 'personal';
    const key = obj.metadata?.license_key || generateLicenseKey(plan === 'team' ? 'T' : 'P');
    const expiryDate = new Date();
    expiryDate.setUTCMonth(expiryDate.getUTCMonth() + (plan === 'annual' ? 12 : 1));

    const record: LicenseRecord = {
      key,
      status: 'active',
      plan,
      expiry: expiryDate.toISOString(),
      device_fingerprints: [],
      stripe_customer_id: obj.customer,
      stripe_subscription_id: obj.subscription,
      created_at: nowIso,
      updated_at: nowIso,
    };
    await putLicense(env, record);
  } else if (
    event.type === 'customer.subscription.updated' ||
    event.type === 'customer.subscription.deleted'
  ) {
    const key = obj.metadata?.license_key;
    if (key) {
      const existing = await getLicense(env, key);
      if (existing) {
        existing.status =
          event.type === 'customer.subscription.deleted'
            ? 'revoked'
            : obj.status === 'active' || obj.status === 'trialing'
              ? 'active'
              : 'past_due';
        if (obj.current_period_end) {
          existing.expiry = new Date(obj.current_period_end * 1000).toISOString();
        }
        existing.updated_at = nowIso;
        await putLicense(env, existing);
      }
    }
  }

  await markIdempotentProcessed(env, event.id);
  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}
