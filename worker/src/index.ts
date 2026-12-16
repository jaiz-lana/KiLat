import type { Env } from './types';
import { handleVerifyLicense } from './verify-license';
import { handleProxyCloudConvert } from './proxy-cloudconvert';
import { handleStripeWebhook } from './stripe-webhook';
import { checkRateLimit } from './utils/rate-limit';

function withCors(response: Response, origin: string): Response {
  const headers = new Headers(response.headers);
  headers.set('Access-Control-Allow-Origin', origin || '*');
  headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Content-Type, X-License-Key, X-Device-Fingerprint');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = env.ALLOWED_ORIGIN || '*';

    if (request.method === 'OPTIONS') {
      return withCors(new Response(null, { status: 204 }), origin);
    }

    const clientIp = request.headers.get('CF-Connecting-IP') || '127.0.0.1';
    const rl = await checkRateLimit(env, clientIp, 60, 60);
    if (!rl.allowed) {
      return withCors(
        new Response(JSON.stringify({ error: 'RATE_LIMIT_EXCEEDED' }), {
          status: 429,
          headers: { 'Content-Type': 'application/json' },
        }),
        origin
      );
    }

    let response: Response;
    if (url.pathname === '/verify-license' && request.method === 'GET') {
      response = await handleVerifyLicense(request, env);
    } else if (url.pathname === '/proxy-cloudconvert' && request.method === 'POST') {
      response = await handleProxyCloudConvert(request, env);
    } else if (url.pathname === '/stripe-webhook' && request.method === 'POST') {
      response = await handleStripeWebhook(request, env);
    } else if (url.pathname === '/health' && request.method === 'GET') {
      response = new Response(JSON.stringify({ ok: true, service: 'kilat-pro-worker' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    } else {
      response = new Response(JSON.stringify({ error: 'Not Found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return withCors(response, origin);
  },
};
