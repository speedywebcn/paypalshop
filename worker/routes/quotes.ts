import { Hono } from "hono";
import { desc, eq } from "drizzle-orm";
import type { AppEnv } from "../types";
import { designPackages, quoteLines, quoteTiers, quotes, users } from "../db/schema";
import { mustUser, requireAuth, requireAdmin } from "../lib/auth";
import { newId, nowIso, quoteNo } from "../lib/ids";

const quotesRouter = new Hono<AppEnv>();

quotesRouter.use("*", requireAuth);

quotesRouter.get("/", async (c) => {
  const user = mustUser(c);
  const db = c.get("db");
  const rows =
    user.role === "admin"
      ? await db.select().from(quotes).orderBy(desc(quotes.createdAt)).all()
      : await db
          .select()
          .from(quotes)
          .where(eq(quotes.customerId, user.id))
          .orderBy(desc(quotes.createdAt))
          .all();
  // Customers only see non-draft quotes
  const visible =
    user.role === "admin" ? rows : rows.filter((q) => q.status !== "draft");
  return c.json({ quotes: visible });
});

quotesRouter.get("/:id", async (c) => {
  const user = mustUser(c);
  const db = c.get("db");
  const quote = await db
    .select()
    .from(quotes)
    .where(eq(quotes.id, c.req.param("id")!))
    .get();
  if (!quote) return c.json({ error: "Not found" }, 404);
  if (user.role !== "admin" && quote.customerId !== user.id) {
    return c.json({ error: "Forbidden" }, 403);
  }
  if (user.role !== "admin" && quote.status === "draft") {
    return c.json({ error: "Not found" }, 404);
  }
  const lines = await db
    .select()
    .from(quoteLines)
    .where(eq(quoteLines.quoteId, quote.id))
    .all();
  const tiers = await db
    .select()
    .from(quoteTiers)
    .where(eq(quoteTiers.quoteId, quote.id))
    .all();
  return c.json({ quote, lines, tiers });
});

/** Admin creates quote — not blocked by sample payment status */
quotesRouter.post("/", requireAdmin, async (c) => {
  const body = await c.req.json<{
    customerId?: string;
    designId?: string | null;
    sampleOrderId?: string | null;
    currency?: string;
    validUntil?: string;
    paymentTerms?: string;
    leadTime?: string;
    incoterms?: string;
    notes?: string;
    internalNotes?: string;
    lines?: Array<{
      lineType?: string;
      description: string;
      qty?: number;
      unit?: string;
      unitPrice?: number;
      includeInTier?: boolean;
    }>;
    tiers?: Array<{ minQty: number; maxQty?: number | null; unitPrice: number }>;
    publish?: boolean;
  }>();

  if (!body.customerId) return c.json({ error: "customerId required" }, 400);
  const customer = await c
    .get("db")
    .select()
    .from(users)
    .where(eq(users.id, body.customerId))
    .get();
  if (!customer) return c.json({ error: "Customer not found" }, 404);

  if (body.designId) {
    const design = await c
      .get("db")
      .select()
      .from(designPackages)
      .where(eq(designPackages.id, body.designId))
      .get();
    if (!design) return c.json({ error: "Design package not found" }, 404);
  }

  const lines = (body.lines ?? []).filter((l) => l.description?.trim());
  if (lines.length === 0) return c.json({ error: "At least one quote line is required" }, 400);

  const id = newId("qte");
  const now = nowIso();
  const no = quoteNo();
  const status = body.publish === false ? "draft" : "sent";

  await c.get("db").insert(quotes).values({
    id,
    quoteNo: no,
    customerId: body.customerId,
    designId: body.designId || null,
    sampleOrderId: body.sampleOrderId || null,
    currency: body.currency || "USD",
    validUntil: body.validUntil || null,
    paymentTerms: body.paymentTerms || null,
    leadTime: body.leadTime || null,
    incoterms: body.incoterms || null,
    notes: body.notes || null,
    internalNotes: body.internalNotes || null,
    status,
    createdAt: now,
    updatedAt: now,
  });

  let i = 0;
  for (const line of lines) {
    await c.get("db").insert(quoteLines).values({
      id: newId("qln"),
      quoteId: id,
      lineType: line.lineType || "other",
      description: line.description,
      qty: line.qty ?? 1,
      unit: line.unit || "pcs",
      unitPrice: line.unitPrice ?? 0,
      includeInTier: line.includeInTier ? 1 : 0,
      sortOrder: i++,
    });
  }

  for (const tier of body.tiers ?? []) {
    await c.get("db").insert(quoteTiers).values({
      id: newId("qtr"),
      quoteId: id,
      minQty: tier.minQty,
      maxQty: tier.maxQty ?? null,
      unitPrice: tier.unitPrice,
    });
  }

  return c.json({ quote: { id, quoteNo: no, status } }, 201);
});

quotesRouter.post("/:id/publish", requireAdmin, async (c) => {
  const db = c.get("db");
  const id = c.req.param("id")!;
  const quote = await db.select().from(quotes).where(eq(quotes.id, id)).get();
  if (!quote) return c.json({ error: "Not found" }, 404);
  await db
    .update(quotes)
    .set({ status: "sent", updatedAt: nowIso() })
    .where(eq(quotes.id, id));
  // TODO: email info@routy.vip
  return c.json({ ok: true, status: "sent" });
});

/** Customer optional accept — not required for downstream flow */
quotesRouter.post("/:id/accept", async (c) => {
  const user = mustUser(c);
  const db = c.get("db");
  const id = c.req.param("id")!;
  const quote = await db.select().from(quotes).where(eq(quotes.id, id)).get();
  if (!quote) return c.json({ error: "Not found" }, 404);
  if (user.role !== "admin" && quote.customerId !== user.id) {
    return c.json({ error: "Forbidden" }, 403);
  }
  if (quote.status !== "sent" && user.role !== "admin") {
    return c.json({ error: "Quote is not open for acceptance" }, 400);
  }
  const now = nowIso();
  await db
    .update(quotes)
    .set({
      status: "accepted",
      acceptedAt: now,
      acceptedBy: user.id,
      updatedAt: now,
    })
    .where(eq(quotes.id, id));
  // TODO: notify info@routy.vip
  return c.json({ ok: true, status: "accepted" });
});

/** Admin can set any quote status */
quotesRouter.patch("/:id/status", requireAdmin, async (c) => {
  const body = await c.req.json<{ status?: string }>();
  if (!body.status) return c.json({ error: "status required" }, 400);
  const db = c.get("db");
  const id = c.req.param("id")!;
  const quote = await db.select().from(quotes).where(eq(quotes.id, id)).get();
  if (!quote) return c.json({ error: "Not found" }, 404);
  const adminUser = mustUser(c);

  const now = nowIso();
  await db
    .update(quotes)
    .set({
      status: body.status,
      acceptedAt: body.status === "accepted" ? now : quote.acceptedAt,
      acceptedBy: body.status === "accepted" ? adminUser.id : quote.acceptedBy,
      updatedAt: now,
    })
    .where(eq(quotes.id, id));
  return c.json({ ok: true, status: body.status });
});

export default quotesRouter;
