import type { Env } from './types';
import { getLicense } from './utils/kv';
import { checkAndIncrementUsage } from './usage-tracker';

export async function handleProxyCloudConvert(
  request: Request,
  env: Env
): Promise<Response> {
  const licenseKey = (request.headers.get('X-License-Key') || '').trim().toUpperCase();
  if (!licenseKey) {
    return new Response(JSON.stringify({ error: 'Missing X-License-Key header' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const license = await getLicense(env, licenseKey);
  if (!license || license.status !== 'active' || new Date(license.expiry).getTime() < Date.now()) {
    return new Response(JSON.stringify({ error: 'Invalid or expired license' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const usage = await checkAndIncrementUsage(env, licenseKey, license.plan);
  if (!usage.allowed) {
    return new Response(
      JSON.stringify({
        error: 'FAIR_USE_LIMIT_EXCEEDED',
        count: usage.count,
        limit: usage.limit,
        reset_at: usage.resetAt,
      }),
      { status: 429, headers: { 'Content-Type': 'application/json' } }
    );
  }

  if (!env.CLOUDCONVERT_API_KEY) {
    return new Response(JSON.stringify({ error: 'CloudConvert API key not configured' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const body = await request.json<{ template?: string; filename?: string }>().catch(() => ({}));
  const filename = body.filename || 'rekening-koran.pdf';

  const ccRes = await fetch('https://api.cloudconvert.com/v2/jobs', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.CLOUDCONVERT_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      tasks: {
        'import-pdf': { operation: 'import/upload' },
        'convert-xlsx': {
          operation: 'convert',
          input: 'import-pdf',
          input_format: 'pdf',
          output_format: 'xlsx',
          filename: filename.replace(/\.pdf$/i, '.xlsx'),
        },
        'export-xlsx': {
          operation: 'export/url',
          input: 'convert-xlsx',
          inline: false,
          archive_multiple_files: false,
        },
      },
      tag: `kilat:${licenseKey}:${body.template || 'generic'}`,
    }),
  });

  const ccData = await ccRes.json();
  return new Response(
    JSON.stringify({
      job: ccData,
      usage: {
        count: usage.count,
        limit: usage.limit,
        warning: usage.warning,
      },
    }),
    {
      status: ccRes.status,
      headers: { 'Content-Type': 'application/json' },
    }
  );
}
