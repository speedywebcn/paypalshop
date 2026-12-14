/* Generated-style Env bindings for Routy portal. Re-run `npm run cf-typegen` after wrangler login. */
interface Env {
  DB: D1Database;
  FILES: R2Bucket;
  SESSIONS: KVNamespace;
  APP_NAME: string;
  PORTAL_DOMAIN: string;
  NOTIFY_EMAIL: string;
  SAMPLE_UNIT_PRICE_USD: string;
  PAYPAL_NCP_LINK: string;
  SESSION_SECRET?: string;
  PAYPAL_CLIENT_ID?: string;
  PAYPAL_CLIENT_SECRET?: string;
  PAYPAL_WEBHOOK_ID?: string;
  PAYPAL_MODE?: string;
}
