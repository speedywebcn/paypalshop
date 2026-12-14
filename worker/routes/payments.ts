import { Hono } from "hono";
import { desc, eq } from "drizzle-orm";
import type { AppEnv } from "../types";
import { bankAccounts, fxRates, paymentLinks, settings } from "../db/schema";
import { requireAuth, requireAdmin } from "../lib/auth";
import { newId, nowIso } from "../lib/ids";
import { usdToPayCurrency } from "../lib/money";

const DEFAULT_NCP = "https://www.paypal.com/ncp/payment/3A9X9NNSMGH6A";

const payments = new Hono<AppEnv>();

payments.get("/bank-accounts", async (c) => {
  const rows = await c
    .get("db")
    .select()
    .from(bankAccounts)
    .where(eq(bankAccounts.isActive, 1))
    .all();
  const row = await c
    .get("db")
    .select()
    .from(settings)
    .where(eq(settings.key, "paypal_ncp_link"))
    .get();
  const paypalNcpLink =
    row?.value?.trim() || c.env.PAYPAL_NCP_LINK?.trim() || DEFAULT_NCP;
  return c.json({ bankAccounts: rows, paypalNcpLink });
});

payments.get("/fx-rates", async (c) => {
  const rows = await c.get("db").select().from(fxRates).all();
  return c.json({ rates: rows });
});

payments.get("/link/:token", async (c) => {
  const link = await c
    .get("db")
    .select()
    .from(paymentLinks)
    .where(eq(paymentLinks.token, c.req.param("token")!))
    .get();
  if (!link) return c.json({ error: "Not found" }, 404);
  return c.json({
    payment: {
      token: link.token,
      description: link.description,
      amount: link.amount,
      currency: link.currency,
      amountUsd: link.amountUsd,
      fxRate: link.fxRate,
      status: link.status,
    },
  });
});

payments.use("/admin/*", requireAuth, requireAdmin);

payments.get("/admin/links", async (c) => {
  const rows = await c
    .get("db")
    .select()
    .from(paymentLinks)
    .orderBy(desc(paymentLinks.createdAt))
    .all();
  return c.json({ links: rows });
});

payments.post("/admin/links", async (c) => {
  const body = await c.req.json<{
    customerId?: string;
    quoteId?: string | null;
    description?: string;
    amountUsd?: number;
    currency?: string;
    amount?: number;
  }>();

  if (!body.customerId) return c.json({ error: "customerId required" }, 400);

  const currency = (body.currency ?? "USD").toUpperCase();
  let amountUsd = body.amountUsd ?? null;
  let fxRate: number | null = 1;
  let amount = body.amount;

  if (amountUsd != null) {
    if (currency === "USD") {
      fxRate = 1;
      amount = amountUsd;
    } else {
      const fx = await c
        .get("db")
        .select()
        .from(fxRates)
        .where(eq(fxRates.quoteCurrency, currency))
        .get();
      if (!fx) return c.json({ error: `FX rate for ${currency} not configured` }, 400);
      fxRate = fx.rate;
      amount = usdToPayCurrency(amountUsd, fxRate);
    }
  }

  if (amount == null || !(amount > 0)) {
    return c.json({ error: "amount or amountUsd required" }, 400);
  }

  const id = newId("pay");
  const token = crypto.randomUUID().replace(/-/g, "");
  const now = nowIso();

  await c.get("db").insert(paymentLinks).values({
    id,
    token,
    customerId: body.customerId,
    quoteId: body.quoteId || null,
    description: body.description || null,
    amountUsd,
    amount,
    currency,
    fxRate,
    status: "pending",
    createdAt: now,
    updatedAt: now,
  });

  const domain = c.env.PORTAL_DOMAIN || "order.routy.vip";
  return c.json(
    {
      link: {
        id,
        token,
        url: `https://${domain}/pay/${token}`,
        amount,
        currency,
        amountUsd,
        fxRate,
      },
    },
    201,
  );
});

payments.patch("/admin/links/:id/status", async (c) => {
  const body = await c.req.json<{ status?: string }>();
  if (!body.status) return c.json({ error: "status required" }, 400);
  const db = c.get("db");
  const id = c.req.param("id")!;
  const existing = await db.select().from(paymentLinks).where(eq(paymentLinks.id, id)).get();
  if (!existing) return c.json({ error: "Not found" }, 404);
  const now = nowIso();
  await db
    .update(paymentLinks)
    .set({
      status: body.status,
      paidAt: body.status === "paid" ? now : existing.paidAt,
      updatedAt: now,
    })
    .where(eq(paymentLinks.id, id));
  return c.json({ ok: true });
});

export default payments;
