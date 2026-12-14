import { Hono } from "hono";
import { eq } from "drizzle-orm";
import type { AppEnv } from "../types";
import { users } from "../db/schema";
import {
  clearSessionCookie,
  createSession,
  requireAuth,
  resolveUser,
  sessionCookie,
} from "../lib/auth";
import { hashPassword, verifyPassword } from "../lib/password";
import { newId, nowIso } from "../lib/ids";

const auth = new Hono<AppEnv>();

auth.get("/me", async (c) => {
  const user = await resolveUser(c.get("db"), c.req.header("Cookie"));
  if (!user) return c.json({ user: null });
  return c.json({ user });
});

auth.post("/register", async (c) => {
  const body = await c.req.json<{
    email?: string;
    password?: string;
    companyName?: string;
    contactName?: string;
  }>();
  const email = body.email?.trim().toLowerCase();
  const password = body.password ?? "";
  if (!email || password.length < 8) {
    return c.json({ error: "Valid email and password (8+) required" }, 400);
  }

  const db = c.get("db");
  const existing = await db.select().from(users).where(eq(users.email, email)).get();
  if (existing) return c.json({ error: "Email already registered" }, 409);

  const id = newId("usr");
  const now = nowIso();
  await db.insert(users).values({
    id,
    email,
    passwordHash: await hashPassword(password),
    role: "customer",
    status: "active",
    companyName: body.companyName?.trim() || null,
    contactName: body.contactName?.trim() || null,
    mustChangePassword: 0,
    createdAt: now,
    updatedAt: now,
  });

  const sid = await createSession(db, id);
  c.header("Set-Cookie", sessionCookie(sid));
  return c.json({
    user: {
      id,
      email,
      role: "customer" as const,
      companyName: body.companyName?.trim() || null,
      contactName: body.contactName?.trim() || null,
      mustChangePassword: false,
    },
  });
});

auth.post("/login", async (c) => {
  const body = await c.req.json<{ email?: string; password?: string }>();
  const email = body.email?.trim().toLowerCase();
  const password = body.password ?? "";
  if (!email || !password) return c.json({ error: "Email and password required" }, 400);

  const db = c.get("db");
  const row = await db.select().from(users).where(eq(users.email, email)).get();
  if (!row || row.status !== "active") {
    return c.json({ error: "Invalid credentials" }, 401);
  }
  const ok = await verifyPassword(password, row.passwordHash);
  if (!ok) return c.json({ error: "Invalid credentials" }, 401);

  const sid = await createSession(db, row.id);
  c.header("Set-Cookie", sessionCookie(sid));
  return c.json({
    user: {
      id: row.id,
      email: row.email,
      role: row.role,
      companyName: row.companyName,
      contactName: row.contactName,
      mustChangePassword: row.mustChangePassword === 1,
    },
  });
});

auth.post("/logout", requireAuth, async (c) => {
  c.header("Set-Cookie", clearSessionCookie());
  return c.json({ ok: true });
});

export default auth;
