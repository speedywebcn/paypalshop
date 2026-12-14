import { Hono } from "hono";
import { desc, eq } from "drizzle-orm";
import type { Db } from "../db";
import type { AppEnv } from "../types";
import { designPackages, fxRates, sampleOrderLines, sampleOrders, settings } from "../db/schema";
import { mustUser, requireAuth, requireAdmin } from "../lib/auth";
import { newId, nowIso } from "../lib/ids";
import { calcSampleTotalUsd, usdToPayCurrency } from "../lib/money";

type SampleLineInput = { size?: string; color?: string; qty?: number };

const samples = new Hono<AppEnv>();

samples.use("*", requireAuth);

async function getUnitPriceUsd(db: Db, envPrice: string) {
  const row = await db
    .select()
    .from(settings)
    .where(eq(settings.key, "sample_unit_price_usd"))
    .get();
  const n = Number(row?.value ?? envPrice);
  return Number.isFinite(n) && n > 0 ? n : 45;
}

samples.get("/", async (c) => {
  const user = mustUser(c);
  const db = c.get("db");
  const rows =
    user.role === "admin"
      ? await db.select().from(sampleOrders).orderBy(desc(sampleOrders.createdAt)).all()
      : await db
          .select()
          .from(sampleOrders)
          .where(eq(sampleOrders.customerId, user.id))
          .orderBy(desc(sampleOrders.createdAt))
          .all();
  return c.json({ samples: rows });
});

samples.get("/:id", async (c) => {
  const user = mustUser(c);
  const db = c.get("db");
  const order = await db
    .select()
    .from(sampleOrders)
    .where(eq(sampleOrders.id, c.req.param("id")!))
    .get();
  if (!order) return c.json({ error: "Not found" }, 404);
  if (user.role !== "admin" && order.customerId !== user.id) {
    return c.json({ error: "Forbidden" }, 403);
  }
  const lines = await db
    .select()
    .from(sampleOrderLines)
    .where(eq(sampleOrderLines.sampleOrderId, order.id))
    .all();
  return c.json({ sample: order, lines });
});

samples.post("/", async (c) => {
  const user = mustUser(c);
  const db = c.get("db");
  const body = await c.req.json<{
    customerId?: string;
    designId?: string | null;
    lines?: SampleLineInput[];
    payCurrency?: string;
    unitPriceUsd?: number;
  }>();

  // Customers can only create for themselves; admin may set customerId
  const customerId =
    user.role === "admin" && body.customerId ? body.customerId : user.id;

  const lines = (body.lines ?? []).filter((l) => (l.qty ?? 0) > 0);
  if (lines.length === 0) {
    return c.json({ error: "At least one sample line with qty > 0 required" }, 400);
  }

  if (body.designId) {
    const design = await db
      .select()
      .from(designPackages)
      .where(eq(designPackages.id, body.designId))
      .get();
    if (!design) return c.json({ error: "Design package not found" }, 404);
    if (user.role !== "admin" && design.customerId !== customerId) {
      return c.json({ error: "Design package does not belong to this customer" }, 403);
    }
  }

  const qty = lines.reduce((s, l) => s + (l.qty ?? 0), 0);
  const unitPriceUsd =
    user.role === "admin" && body.unitPriceUsd != null
      ? body.unitPriceUsd
      : await getUnitPriceUsd(db, c.env.SAMPLE_UNIT_PRICE_USD);

  const amountUsd = calcSampleTotalUsd(qty, unitPriceUsd);
  const payCurrency = (body.payCurrency ?? "USD").toUpperCase();

  let fxRate = 1;
  if (payCurrency !== "USD") {
    const fx = await db
      .select()
      .from(fxRates)
      .where(eq(fxRates.quoteCurrency, payCurrency))
      .get();
    if (!fx) return c.json({ error: `FX rate for ${payCurrency} not configured` }, 400);
    fxRate = fx.rate;
  }

  const amountPayCurrency = usdToPayCurrency(amountUsd, fxRate);
  const id = newId("smp");
  const now = nowIso();

  await db.insert(sampleOrders).values({
    id,
    customerId,
    designId: body.designId || null, // may be unbound
    unitPriceUsd,
    qty,
    amountUsd,
    payCurrency,
    fxRate,
    amountPayCurrency,
    paymentStatus: "awaiting_payment",
    status: "awaiting_payment",
    createdAt: now,
    updatedAt: now,
  });

  for (const line of lines) {
    await db.insert(sampleOrderLines).values({
      id: newId("sml"),
      sampleOrderId: id,
      size: line.size || null,
      color: line.color || null,
      qty: line.qty ?? 1,
    });
  }

  return c.json(
    {
      sample: {
        id,
        customerId,
        designId: body.designId || null,
        unitPriceUsd,
        qty,
        amountUsd,
        payCurrency,
        fxRate,
        amountPayCurrency,
        paymentStatus: "awaiting_payment",
      },
    },
    201,
  );
});

/** Admin: update payment status (bank transfer / waive / etc.) */
samples.patch("/:id/payment-status", requireAdmin, async (c) => {
  const body = await c.req.json<{ paymentStatus?: string; internalNote?: string }>();
  if (!body.paymentStatus) return c.json({ error: "paymentStatus required" }, 400);

  const db = c.get("db");
  const id = c.req.param("id")!;
  const existing = await db.select().from(sampleOrders).where(eq(sampleOrders.id, id)).get();
  if (!existing) return c.json({ error: "Not found" }, 404);

  await db
    .update(sampleOrders)
    .set({
      paymentStatus: body.paymentStatus,
      status: body.paymentStatus === "paid" ? "paid" : existing.status,
      internalNote: body.internalNote ?? existing.internalNote,
      updatedAt: nowIso(),
    })
    .where(eq(sampleOrders.id, id));

  return c.json({ ok: true });
});

/** Placeholder: create PayPal order — wire credentials in Phase 1 payment work */
samples.post("/:id/paypal/create", async (c) => {
  const user = mustUser(c);
  const db = c.get("db");
  const order = await db
    .select()
    .from(sampleOrders)
    .where(eq(sampleOrders.id, c.req.param("id")!))
    .get();
  if (!order) return c.json({ error: "Not found" }, 404);
  if (user.role !== "admin" && order.customerId !== user.id) {
    return c.json({ error: "Forbidden" }, 403);
  }
  if (!c.env.PAYPAL_CLIENT_ID || !c.env.PAYPAL_CLIENT_SECRET) {
    return c.json(
      {
        error: "PayPal not configured",
        hint: "Set PAYPAL_CLIENT_ID / PAYPAL_CLIENT_SECRET secrets",
        preview: {
          amount: order.amountPayCurrency,
          currency: order.payCurrency,
          amountUsd: order.amountUsd,
          fxRate: order.fxRate,
        },
      },
      501,
    );
  }
  return c.json({ error: "PayPal checkout wiring pending" }, 501);
});

export default samples;
