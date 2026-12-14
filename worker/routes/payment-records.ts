import { Hono } from "hono";
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../db";
import type { AppEnv } from "../types";
import {
  paymentRecords,
  productionOrderInstallments,
  sampleOrders,
  users,
} from "../db/schema";
import { mustUser, requireAuth, requireAdmin } from "../lib/auth";
import { newId, nowIso } from "../lib/ids";
import { roundMoney } from "../lib/money";
import { recalcOrderPaymentStatus } from "../lib/orders";

const METHODS = new Set(["paypal", "alipay", "wechat", "bank_wire", "cash", "other"]);

const paymentRecordsRouter = new Hono<AppEnv>();

paymentRecordsRouter.use("*", requireAuth);

function publicRecord(
  row: typeof paymentRecords.$inferSelect,
  customer?: { email: string; companyName: string | null } | null,
  includeInternal = false,
) {
  return {
    id: row.id,
    customerId: row.customerId,
    customerEmail: customer?.email ?? null,
    customerCompany: customer?.companyName ?? null,
    method: row.method,
    payee: row.payee,
    description: row.description,
    amount: row.amount,
    currency: row.currency,
    paidAt: row.paidAt,
    sampleOrderId: row.sampleOrderId,
    quoteId: row.quoteId,
    productionOrderId: row.productionOrderId,
    installmentId: row.installmentId,
    status: row.status,
    voidReason: includeInternal ? row.voidReason : null,
    internalNote: includeInternal ? row.internalNote : null,
    createdBy: includeInternal ? row.createdBy : null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function syncLinkedPaid(
  db: Db,
  opts: {
    sampleOrderId?: string | null;
    installmentId?: string | null;
    paidAt: string;
  },
) {
  const now = nowIso();
  if (opts.sampleOrderId) {
    await db
      .update(sampleOrders)
      .set({
        paymentStatus: "paid",
        status: "paid",
        updatedAt: now,
      })
      .where(eq(sampleOrders.id, opts.sampleOrderId));
  }
  if (opts.installmentId) {
    const inst = await db
      .select()
      .from(productionOrderInstallments)
      .where(eq(productionOrderInstallments.id, opts.installmentId))
      .get();
    if (inst) {
      await db
        .update(productionOrderInstallments)
        .set({
          paymentStatus: "paid",
          paidAt: opts.paidAt.includes("T") ? opts.paidAt : `${opts.paidAt}T00:00:00.000Z`,
          updatedAt: now,
        })
        .where(eq(productionOrderInstallments.id, opts.installmentId));
      await recalcOrderPaymentStatus(db, inst.orderId);
    }
  }
}

paymentRecordsRouter.get("/", async (c) => {
  const user = mustUser(c);
  const db = c.get("db");
  const customerId = c.req.query("customerId");
  const status = c.req.query("status");

  let rows =
    user.role === "admin"
      ? await db.select().from(paymentRecords).orderBy(desc(paymentRecords.paidAt)).all()
      : await db
          .select()
          .from(paymentRecords)
          .where(
            and(
              eq(paymentRecords.customerId, user.id),
              eq(paymentRecords.status, "recorded"),
            ),
          )
          .orderBy(desc(paymentRecords.paidAt))
          .all();

  if (user.role === "admin" && customerId) {
    rows = rows.filter((r) => r.customerId === customerId);
  }
  if (user.role === "admin" && status) {
    rows = rows.filter((r) => r.status === status);
  }

  const customerIds = [...new Set(rows.map((r) => r.customerId))];
  const customerMap = new Map<string, { email: string; companyName: string | null }>();
  if (user.role === "admin" && customerIds.length > 0) {
    const allUsers = await db.select().from(users).all();
    for (const u of allUsers) {
      if (customerIds.includes(u.id)) {
        customerMap.set(u.id, { email: u.email, companyName: u.companyName });
      }
    }
  }

  return c.json({
    records: rows.map((r) =>
      publicRecord(r, customerMap.get(r.customerId), user.role === "admin"),
    ),
  });
});

paymentRecordsRouter.post("/", requireAdmin, async (c) => {
  const admin = mustUser(c);
  const db = c.get("db");
  const body = await c.req.json<{
    customerId?: string;
    method?: string;
    payee?: string;
    description?: string;
    amount?: number;
    currency?: string;
    paidAt?: string;
    sampleOrderId?: string | null;
    quoteId?: string | null;
    productionOrderId?: string | null;
    installmentId?: string | null;
    internalNote?: string | null;
    syncBusinessStatus?: boolean;
  }>();

  if (!body.customerId) return c.json({ error: "customerId required" }, 400);
  const method = (body.method ?? "").trim();
  if (!METHODS.has(method)) {
    return c.json(
      { error: "method must be paypal, alipay, wechat, bank_wire, cash, or other" },
      400,
    );
  }
  const payee = body.payee?.trim();
  const description = body.description?.trim();
  if (!payee) return c.json({ error: "payee required" }, 400);
  if (!description) return c.json({ error: "description required" }, 400);
  if (body.amount == null || !(Number(body.amount) > 0)) {
    return c.json({ error: "amount must be > 0" }, 400);
  }

  const customer = await db
    .select()
    .from(users)
    .where(eq(users.id, body.customerId))
    .get();
  if (!customer) return c.json({ error: "Customer not found" }, 404);

  const paidAt =
    body.paidAt?.trim() ||
    new Date().toISOString().slice(0, 10);

  const id = newId("prc");
  const now = nowIso();
  const row = {
    id,
    customerId: body.customerId,
    method,
    payee,
    description,
    amount: roundMoney(Number(body.amount)),
    currency: (body.currency ?? "USD").toUpperCase(),
    paidAt,
    sampleOrderId: body.sampleOrderId || null,
    quoteId: body.quoteId || null,
    productionOrderId: body.productionOrderId || null,
    installmentId: body.installmentId || null,
    status: "recorded",
    voidReason: null as string | null,
    internalNote: body.internalNote?.trim() || null,
    createdBy: admin.id,
    createdAt: now,
    updatedAt: now,
  };

  await db.insert(paymentRecords).values(row);

  if (body.syncBusinessStatus) {
    await syncLinkedPaid(db, {
      sampleOrderId: row.sampleOrderId,
      installmentId: row.installmentId,
      paidAt: row.paidAt,
    });
  }

  return c.json(
    {
      record: publicRecord(row, {
        email: customer.email,
        companyName: customer.companyName,
      }, true),
    },
    201,
  );
});

paymentRecordsRouter.patch("/:id", requireAdmin, async (c) => {
  const db = c.get("db");
  const id = c.req.param("id")!;
  const existing = await db
    .select()
    .from(paymentRecords)
    .where(eq(paymentRecords.id, id))
    .get();
  if (!existing) return c.json({ error: "Not found" }, 404);
  if (existing.status === "void") {
    return c.json({ error: "Cannot edit a voided record" }, 400);
  }

  const body = await c.req.json<{
    method?: string;
    payee?: string;
    description?: string;
    amount?: number;
    currency?: string;
    paidAt?: string;
    sampleOrderId?: string | null;
    quoteId?: string | null;
    productionOrderId?: string | null;
    installmentId?: string | null;
    internalNote?: string | null;
    syncBusinessStatus?: boolean;
  }>();

  if (body.method != null && !METHODS.has(body.method)) {
    return c.json({ error: "invalid method" }, 400);
  }
  if (body.amount != null && !(Number(body.amount) > 0)) {
    return c.json({ error: "amount must be > 0" }, 400);
  }

  const next = {
    method: body.method ?? existing.method,
    payee: body.payee?.trim() ?? existing.payee,
    description: body.description?.trim() ?? existing.description,
    amount: body.amount != null ? roundMoney(Number(body.amount)) : existing.amount,
    currency: body.currency ? body.currency.toUpperCase() : existing.currency,
    paidAt: body.paidAt?.trim() || existing.paidAt,
    sampleOrderId:
      body.sampleOrderId !== undefined ? body.sampleOrderId || null : existing.sampleOrderId,
    quoteId: body.quoteId !== undefined ? body.quoteId || null : existing.quoteId,
    productionOrderId:
      body.productionOrderId !== undefined
        ? body.productionOrderId || null
        : existing.productionOrderId,
    installmentId:
      body.installmentId !== undefined ? body.installmentId || null : existing.installmentId,
    internalNote:
      body.internalNote !== undefined
        ? body.internalNote?.trim() || null
        : existing.internalNote,
    updatedAt: nowIso(),
  };

  await db.update(paymentRecords).set(next).where(eq(paymentRecords.id, id));

  if (body.syncBusinessStatus) {
    await syncLinkedPaid(db, {
      sampleOrderId: next.sampleOrderId,
      installmentId: next.installmentId,
      paidAt: next.paidAt,
    });
  }

  const updated = await db
    .select()
    .from(paymentRecords)
    .where(eq(paymentRecords.id, id))
    .get();
  return c.json({ record: publicRecord(updated!, null, true) });
});

paymentRecordsRouter.patch("/:id/void", requireAdmin, async (c) => {
  const db = c.get("db");
  const id = c.req.param("id")!;
  const existing = await db
    .select()
    .from(paymentRecords)
    .where(eq(paymentRecords.id, id))
    .get();
  if (!existing) return c.json({ error: "Not found" }, 404);
  if (existing.status === "void") return c.json({ error: "Already voided" }, 400);

  let reason: string | null = null;
  try {
    const body = await c.req.json<{ reason?: string }>();
    reason = body.reason?.trim() || null;
  } catch {
    /* empty body ok */
  }
  await db
    .update(paymentRecords)
    .set({
      status: "void",
      voidReason: reason,
      updatedAt: nowIso(),
    })
    .where(eq(paymentRecords.id, id));

  const updated = await db
    .select()
    .from(paymentRecords)
    .where(eq(paymentRecords.id, id))
    .get();
  return c.json({ record: publicRecord(updated!, null, true) });
});

export default paymentRecordsRouter;
