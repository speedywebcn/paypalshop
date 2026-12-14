import { Hono } from "hono";
import { desc, eq } from "drizzle-orm";
import type { AppEnv } from "../types";
import { designAttachments, designPackages } from "../db/schema";
import { mustUser, requireAuth } from "../lib/auth";
import { newId, nowIso } from "../lib/ids";
import {
  MAX_UPLOAD_BYTES,
  attachmentPublicMeta,
  designObjectKey,
  isAllowedMime,
  isResponse,
  requireFiles,
} from "../lib/r2";

const designs = new Hono<AppEnv>();

designs.use("*", requireAuth);

designs.get("/", async (c) => {
  const user = mustUser(c);
  const db = c.get("db");
  const rows =
    user.role === "admin"
      ? await db.select().from(designPackages).orderBy(desc(designPackages.createdAt)).all()
      : await db
          .select()
          .from(designPackages)
          .where(eq(designPackages.customerId, user.id))
          .orderBy(desc(designPackages.createdAt))
          .all();
  return c.json({ designs: rows });
});

/** Download attachment (auth + ownership) */
designs.get("/attachments/:attId/file", async (c) => {
  const user = mustUser(c);
  const db = c.get("db");
  const files = requireFiles(c);
  if (isResponse(files)) return files;

  const att = await db
    .select()
    .from(designAttachments)
    .where(eq(designAttachments.id, c.req.param("attId")!))
    .get();
  if (!att) return c.json({ error: "Not found" }, 404);

  const design = await db
    .select()
    .from(designPackages)
    .where(eq(designPackages.id, att.designId))
    .get();
  if (!design) return c.json({ error: "Not found" }, 404);
  if (user.role !== "admin" && design.customerId !== user.id) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const obj = await files.get(att.r2Key);
  if (!obj) return c.json({ error: "File missing in storage" }, 404);

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set(
    "Content-Disposition",
    `attachment; filename*=UTF-8''${encodeURIComponent(att.filename)}`,
  );
  if (att.mime) headers.set("Content-Type", att.mime);
  headers.set("Cache-Control", "private, max-age=60");

  return new Response(obj.body, { headers });
});

designs.delete("/attachments/:attId", async (c) => {
  const user = mustUser(c);
  const db = c.get("db");
  const files = requireFiles(c);
  if (isResponse(files)) return files;

  const att = await db
    .select()
    .from(designAttachments)
    .where(eq(designAttachments.id, c.req.param("attId")!))
    .get();
  if (!att) return c.json({ error: "Not found" }, 404);

  const design = await db
    .select()
    .from(designPackages)
    .where(eq(designPackages.id, att.designId))
    .get();
  if (!design) return c.json({ error: "Not found" }, 404);
  if (user.role !== "admin" && design.customerId !== user.id) {
    return c.json({ error: "Forbidden" }, 403);
  }

  await files.delete(att.r2Key);
  await db.delete(designAttachments).where(eq(designAttachments.id, att.id));
  return c.json({ ok: true });
});

designs.get("/:id", async (c) => {
  const user = mustUser(c);
  const db = c.get("db");
  const row = await db
    .select()
    .from(designPackages)
    .where(eq(designPackages.id, c.req.param("id")!))
    .get();
  if (!row) return c.json({ error: "Not found" }, 404);
  if (user.role !== "admin" && row.customerId !== user.id) {
    return c.json({ error: "Forbidden" }, 403);
  }
  const attachments = await db
    .select()
    .from(designAttachments)
    .where(eq(designAttachments.designId, row.id))
    .orderBy(desc(designAttachments.createdAt))
    .all();
  return c.json({
    design: row,
    attachments: attachments.map(attachmentPublicMeta),
  });
});

designs.post("/:id/attachments", async (c) => {
  const user = mustUser(c);
  const db = c.get("db");
  const files = requireFiles(c);
  if (isResponse(files)) return files;

  const designId = c.req.param("id")!;
  const design = await db
    .select()
    .from(designPackages)
    .where(eq(designPackages.id, designId))
    .get();
  if (!design) return c.json({ error: "Not found" }, 404);
  if (user.role !== "admin" && design.customerId !== user.id) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const body = await c.req.parseBody({ all: true });
  const raw = body.file;
  const fileList = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const uploads = fileList.filter((f): f is File => f instanceof File);

  if (uploads.length === 0) {
    return c.json({ error: "file field required (multipart)" }, 400);
  }

  const saved: ReturnType<typeof attachmentPublicMeta>[] = [];

  for (const file of uploads) {
    if (file.size <= 0) continue;
    if (file.size > MAX_UPLOAD_BYTES) {
      return c.json(
        { error: `File too large (max ${MAX_UPLOAD_BYTES / (1024 * 1024)}MB)`, filename: file.name },
        413,
      );
    }
    if (!isAllowedMime(file.type)) {
      return c.json({ error: "File type not allowed", filename: file.name, mime: file.type }, 415);
    }

    const key = designObjectKey(design.customerId, design.id, file.name);
    await files.put(key, file.stream(), {
      httpMetadata: { contentType: file.type || "application/octet-stream" },
      customMetadata: {
        filename: file.name,
        uploadedBy: user.id,
        designId: design.id,
      },
    });

    const id = newId("dat");
    const now = nowIso();
    const row = {
      id,
      designId: design.id,
      r2Key: key,
      filename: file.name,
      mime: file.type || null,
      size: file.size,
      createdAt: now,
    };
    await db.insert(designAttachments).values(row);
    saved.push(attachmentPublicMeta(row));
  }

  if (saved.length === 0) {
    return c.json({ error: "No valid files uploaded" }, 400);
  }

  return c.json({ attachments: saved }, 201);
});

designs.post("/", async (c) => {
  const user = mustUser(c);
  const body = await c.req.json<{
    styleName?: string;
    clientStyleNo?: string;
    category?: string;
    gender?: string;
    colors?: string;
    sizeRange?: string;
    fabric?: string;
    needSample?: boolean;
    estProductionQty?: number;
    targetDelivery?: string;
    techSpecs?: string;
    packaging?: string;
    notes?: string;
  }>();

  if (!body.styleName?.trim()) {
    return c.json({ error: "styleName required" }, 400);
  }

  const id = newId("des");
  const now = nowIso();
  const row = {
    id,
    customerId: user.id,
    styleName: body.styleName.trim(),
    clientStyleNo: body.clientStyleNo?.trim() || null,
    category: body.category || null,
    gender: body.gender || null,
    colors: body.colors || null,
    sizeRange: body.sizeRange || null,
    fabric: body.fabric || null,
    needSample: body.needSample ? 1 : 0,
    estProductionQty: body.estProductionQty ?? null,
    targetDelivery: body.targetDelivery || null,
    techSpecs: body.techSpecs || null,
    packaging: body.packaging || null,
    notes: body.notes || null,
    status: "submitted",
    createdAt: now,
    updatedAt: now,
  };
  await c.get("db").insert(designPackages).values(row);
  return c.json({ design: row }, 201);
});

export default designs;
