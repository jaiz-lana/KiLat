# KiLat Pro — Developer Guide

Dokumentasi implementasi **KiLat Pro** (monetisasi *offline-first* di atas KiLat v2.3.0).

## Struktur Baru
- `worker/` — Cloudflare Workers (TypeScript):
  - `GET /verify-license` — Validasi license key di KV Store + batas 3 device.
  - `POST /proxy-cloudconvert` — Proxy CloudConvert API v2 + *fair use tracking*.
  - `POST /stripe-webhook` — Webhook Stripe *idempotent* untuk sinkronisasi langganan ke KV.
- `js/premium.js` — `KiLatPro.isPro()`, `KiLatPro.verifyLicense()`, dan `KiLatPro.convertBankPdfToExcel()`.
- `js/supabase-client.js` — Sinkronisasi metadata *offline-first* ke Supabase (`job_history`, `custom_templates`).
- `js/templates/bank-templates.json` — Mapping kolom rekening koran BCA, BRI, Mandiri, BNI.
- `js/templates/watermark-templates.json` — Preset watermark Handlebars.
- `pages/` — `pricing.html`, `dashboard.html`, `settings.html`.
- `supabase/schema.sql` — Skema PostgreSQL untuk Supabase.

## Setup Lokal & Testing
```bash
cd worker
npm install
npm test
```

## Konfigurasi Produksi
1. Buat KV Namespace di Cloudflare, lalu isi `id` di `worker/wrangler.toml`.
2. Set secrets di Cloudflare Workers:
   ```bash
   wrangler secret put STRIPE_SECRET_KEY
   wrangler secret put STRIPE_WEBHOOK_SECRET
   wrangler secret put CLOUDCONVERT_API_KEY
   ```
3. Jalankan `supabase/schema.sql` di SQL Editor project Supabase Anda.
4. Tambahkan `CLOUDFLARE_API_TOKEN` di GitHub Repository Secrets untuk auto-deploy.
