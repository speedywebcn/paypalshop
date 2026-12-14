# Routy Order Portal

B2B custom apparel portal for **Routy** — design intake, sample billing ($45 USD / pc + FX), quotes, PayPal payment links, bank info, and shipments.

- **Domain:** `order.routy.vip`
- **Notify:** `info@routy.vip`
- **Stack:** Cloudflare Workers + Vite/React + Hono + D1 + R2 + KV

See `docs/Routy-管理系统开发策划方案.md` for the full product plan (v1.1).

## Quick start

```bash
cp .dev.vars.example .dev.vars
npm install
npm run db:migrate:local
npm run dev
```

Open the Vite URL (usually `http://localhost:5173`)

### First admin user

After local migrate, create an admin via API once a customer exists, or insert with wrangler:

```bash
# Register via UI, then promote (example SQL — replace ids/hash as needed):
npx wrangler d1 execute order-routy --local --command \
  "UPDATE users SET role='admin' WHERE email='info@routy.vip';"
```

Or use Admin → Create customer after you have one admin seed.

### Cloudflare resources (first deploy)

1. `npx wrangler login`
2. Create D1 / R2 / KV and paste real IDs into `wrangler.jsonc`:
   - `npx wrangler d1 create order-routy`
   - `npx wrangler r2 bucket create routy-files`
   - `npx wrangler kv namespace create SESSIONS`
3. `npm run db:migrate:remote`
4. Set secrets: `SESSION_SECRET`, `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, …
5. Attach custom domain `order.routy.vip` in Workers dashboard
6. `npm run deploy`

## Scripts

| Script | Purpose |
|--------|---------|
| `npm run dev` | Local Vite + Workers runtime |
| `npm run build` | Production build |
| `npm run deploy` | Build + Wrangler deploy |
| `npm run db:migrate:local` | Apply D1 migrations locally |
| `npm run cf-typegen` | Regenerate Worker binding types |

## API map (skeleton)

| Prefix | Notes |
|--------|--------|
| `/api/auth/*` | register / login / logout / me |
| `/api/designs/*` | design packages |
| `/api/samples/*` | samples (unbound OK) + payment status |
| `/api/quotes/*` | quotes + optional accept |
| `/api/payments/*` | bank accounts, FX, payment links |
| `/api/shipments/*` | shipments (optional sample link) |
| `/api/admin/*` | customers, settings, FX, banks |

PayPal Checkout create endpoints return `501` until secrets are configured.

## R2 attachments

Bucket binding: **`order-routy`** → `env.FILES` (Workers R2 binding; preferred over S3 API in Worker code).

- Design uploads: `POST /api/designs/:id/attachments` (multipart `file`)
- Design download: `GET /api/designs/attachments/:attId/file`
- Shipment uploads (admin): `POST /api/shipments/:id/attachments`
- Shipment download: `GET /api/shipments/attachments/:attId/file`

Object keys: `designs/{customerId}/{designId}/…` · `shipments/{customerId}/{shipmentId}/…`  
Max **50MB** / file. S3-compatible endpoint (external tools only):  
`https://a8d7bca5e5ee90cad0ad2435afdce560.r2.cloudflarestorage.com/order-routy`
