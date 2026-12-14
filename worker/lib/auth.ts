import { eq } from "drizzle-orm";
import type { Context, Next } from "hono";
import type { Db } from "../db";
import { sessions, users } from "../db/schema";
import { newId, nowIso } from "./ids";
import type { AppEnv } from "../types";

const COOKIE = "routy_session";
const SESSION_DAYS = 14;

export type AuthUser = {
  id: string;
  email: string;
  role: "customer" | "admin";
  companyName: string | null;
  contactName: string | null;
  mustChangePassword: boolean;
};

export async function createSession(db: Db, userId: string): Promise<string> {
  const id = newId("ses");
  const expires = new Date();
  expires.setUTCDate(expires.getUTCDate() + SESSION_DAYS);
  await db.insert(sessions).values({
    id,
    userId,
    expiresAt: expires.toISOString(),
    createdAt: nowIso(),
  });
  return id;
}

export function sessionCookie(sessionId: string, maxAgeSec = SESSION_DAYS * 86400): string {
  return `${COOKIE}=${sessionId}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSec}`;
}

export function clearSessionCookie(): string {
  return `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export function readSessionId(cookieHeader: string | undefined): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";").map((p) => p.trim());
  for (const p of parts) {
    const [k, ...rest] = p.split("=");
    if (k === COOKIE) return rest.join("=") || null;
  }
  return null;
}

export async function resolveUser(
  db: Db,
  cookieHeader: string | undefined,
): Promise<AuthUser | null> {
  const sid = readSessionId(cookieHeader);
  if (!sid) return null;
  const row = await db
    .select({
      sessionId: sessions.id,
      expiresAt: sessions.expiresAt,
      id: users.id,
      email: users.email,
      role: users.role,
      status: users.status,
      companyName: users.companyName,
      contactName: users.contactName,
      mustChangePassword: users.mustChangePassword,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(eq(sessions.id, sid))
    .get();

  if (!row) return null;
  if (row.status !== "active") return null;
  if (new Date(row.expiresAt).getTime() < Date.now()) {
    await db.delete(sessions).where(eq(sessions.id, sid));
    return null;
  }

  return {
    id: row.id,
    email: row.email,
    role: row.role,
    companyName: row.companyName,
    contactName: row.contactName,
    mustChangePassword: row.mustChangePassword === 1,
  };
}

export function mustUser(c: Context<AppEnv>): AuthUser {
  const user = c.get("user");
  if (!user) throw new Error("Authenticated user missing");
  return user;
}

export async function requireAuth(c: Context<AppEnv>, next: Next) {
  const user = await resolveUser(c.get("db"), c.req.header("Cookie"));
  if (!user) return c.json({ error: "Unauthorized" }, 401);
  c.set("user", user);
  await next();
}

export async function requireAdmin(c: Context<AppEnv>, next: Next) {
  const user = c.get("user");
  if (!user || user.role !== "admin") {
    return c.json({ error: "Forbidden" }, 403);
  }
  await next();
}
