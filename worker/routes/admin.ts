import { Hono } from "hono";
import { desc, eq } from "drizzle-orm";
import type { AppEnv } from "../types";
import { bankAccounts, fxRates, settings, users } from "../db/schema";
import { mustUser, requireAuth, requireAdmin } from "../lib/auth";
import { hashPassword } from "../lib/password";
import { newId, nowIso } from "../lib/ids";

const admin = new Hono<AppEnv>();

admin.use("*", requireAuth, requireAdmin);

admin.get("/customers", async (c) => {
  const rows = await c
    .get("db")
    .select({
      id: users.id,
      email: users.email,
      role: users.role,
      status: users.status,
      companyName: users.companyName,
      contactName: users.contactName,
      phone: users.phone,
      country: users.country,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(desc(users.createdAt))
    .all();
  return c.json({ customers: rows });
});

/** Admin creates customer account */
admin.post("/customers", async (c) => {
  const body = await c.req.json<{
    email?: string;
    password?: string;
    companyName?: string;
    contactName?: string;
    phone?: string;
    country?: string;
    role?: "customer" | "admin";
  }>();

  const email = body.email?.trim().toLowerCase();
  const password = body.password ?? "";
  if (!email || password.length < 8) {
    return c.json({ error: "Valid email and password (8+) required" }, 400);
  }

  const db = c.get("db");
  const existing = await db.select().from(users).where(eq(users.email, email)).get();
  if (existing) return c.json({ error: "Email already exists" }, 409);

  const id = newId("usr");
  const now = nowIso();
  await db.insert(users).values({
    id,
    email,
    passwordHash: await hashPassword(password),
    role: body.role === "admin" ? "admin" : "customer",
    status: "active",
    companyName: body.companyName?.trim() || null,
    contactName: body.contactName?.trim() || null,
    phone: body.phone || null,
    country: body.country || null,
    mustChangePassword: 1,
    createdAt: now,
    updatedAt: now,
  });

  return c.json({ customer: { id, email } }, 201);
});

admin.patch("/customers/:id/status", async (c) => {
  const body = await c.req.json<{ status?: "active" | "disabled" }>();
  if (!body.status) return c.json({ error: "status required" }, 400);
  await c
    .get("db")
    .update(users)
    .set({ status: body.status, updatedAt: nowIso() })
    .where(eq(users.id, c.req.param("id")!));
  return c.json({ ok: true });
});

admin.get("/settings", async (c) => {
  const rows = await c.get("db").select().from(settings).all();
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return c.json({ settings: map });
});

admin.put("/settings/:key", async (c) => {
  const key = c.req.param("key")!;
  const body = await c.req.json<{ value?: string }>();
  if (body.value == null) return c.json({ error: "value required" }, 400);
  const db = c.get("db");
  const existing = await db.select().from(settings).where(eq(settings.key, key)).get();
  const now = nowIso();
  if (existing) {
    await db.update(settings).set({ value: body.value, updatedAt: now }).where(eq(settings.key, key));
  } else {
    await db.insert(settings).values({ key, value: body.value, updatedAt: now });
  }
  return c.json({ ok: true });
});

admin.get("/fx-rates", async (c) => {
  const rows = await c.get("db").select().from(fxRates).all();
  return c.json({ rates: rows });
});

admin.put("/fx-rates/:currency", async (c) => {
  const currency = c.req.param("currency")!.toUpperCase();
  const body = await c.req.json<{ rate?: number }>();
  if (body.rate == null || !(body.rate > 0)) {
    return c.json({ error: "positive rate required" }, 400);
  }
  const db = c.get("db");
  const existing = await db
    .select()
    .from(fxRates)
    .where(eq(fxRates.quoteCurrency, currency))
    .get();
  const now = nowIso();
  const user = mustUser(c);
  if (existing) {
    await db
      .update(fxRates)
      .set({ rate: body.rate, updatedAt: now, updatedBy: user.id })
      .where(eq(fxRates.id, existing.id));
  } else {
    await db.insert(fxRates).values({
      id: newId("fx"),
      baseCurrency: "USD",
      quoteCurrency: currency,
      rate: body.rate,
      updatedAt: now,
      updatedBy: user.id,
    });
  }
  return c.json({ ok: true });
});

admin.get("/bank-accounts", async (c) => {
  const rows = await c.get("db").select().from(bankAccounts).all();
  return c.json({ bankAccounts: rows });
});

admin.post("/bank-accounts", async (c) => {
  const body = await c.req.json<{
    accountName?: string;
    bankName?: string;
    accountNumber?: string;
    swiftBic?: string;
    bankAddress?: string;
    currency?: string;
    notes?: string;
  }>();
  if (!body.accountName || !body.bankName || !body.accountNumber) {
    return c.json({ error: "accountName, bankName, accountNumber required" }, 400);
  }
  const id = newId("bnk");
  await c.get("db").insert(bankAccounts).values({
    id,
    accountName: body.accountName,
    bankName: body.bankName,
    accountNumber: body.accountNumber,
    swiftBic: body.swiftBic || null,
    bankAddress: body.bankAddress || null,
    currency: body.currency || "USD",
    notes: body.notes || null,
    isActive: 1,
    sortOrder: 0,
    createdAt: nowIso(),
  });
  return c.json({ bankAccount: { id } }, 201);
});

export default admin;
