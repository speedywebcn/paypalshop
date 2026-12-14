import { Hono } from "hono";
import { desc, eq } from "drizzle-orm";
import type { AppEnv } from "../types";
import {
  shipmentAttachments,
  shipmentProductionLinks,
  shipmentSampleLinks,
  shipments,
} from "../db/schema";
import { mustUser, requireAuth, requireAdmin } from "../lib/auth";
import { newId, nowIso, shipmentNo } from "../lib/ids";
import {
  MAX_UPLOAD_BYTES,
  attachmentPublicMeta,
  isAllowedMime,
  isResponse,
  requireFiles,
  shipmentObjectKey,
} from "../lib/r2";

const shipmentsRouter = new Hono<AppEnv>();

shipmentsRouter.use("*", requireAuth);

shipmentsRouter.get("/", async (c) => {
  const user = mustUser(c);
  const db = c.get("db");
  const rows =
    user.role === "admin"
      ? await db.select().from(shipments).orderBy(desc(shipments.createdAt)).all()
      : await db
          .select()
          .from(shipments)
          .where(eq(shipments.customerId, user.id))
          .orderBy(desc(shipments.createdAt))
          .all();
  return c.json({ shipments: rows });
});

shipmentsRouter.get("/attachments/:attId/file", async (c) => {
  const user = mustUser(c);
  const db = c.get("db");
  const files = requireFiles(c);
  if (isResponse(files)) return files;

  const att = await db
    .select()
    .from(shipmentAttachments)
    .where(eq(shipmentAttachments.id, c.req.param("attId")!))
    .get();
  if (!att) return c.json({ error: "Not found" }, 404);

  const shipment = await db
    .select()
    .from(shipments)
    .where(eq(shipments.id, att.shipmentId))
    .get();
  if (!shipment) return c.json({ error: "Not found" }, 404);
  if (user.role !== "admin" && shipment.customerId !== user.id) {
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

shipmentsRouter.post("/:id/attachments", requireAdmin, async (c) => {
  const user = mustUser(c);
  const db = c.get("db");
  const files = requireFiles(c);
  if (isResponse(files)) return files;

  const shipmentId = c.req.param("id")!;
  const shipment = await db
    .select()
    .from(shipments)
    .where(eq(shipments.id, shipmentId))
    .get();
  if (!shipment) return c.json({ error: "Not found" }, 404);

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
      return c.json({ error: "File type not allowed", filename: file.name }, 415);
    }

    const key = shipmentObjectKey(shipment.customerId, shipment.id, file.name);
    await files.put(key, file.stream(), {
      httpMetadata: { contentType: file.type || "application/octet-stream" },
      customMetadata: {
        filename: file.name,
        uploadedBy: user.id,
        shipmentId: shipment.id,
      },
    });

    const id = newId("sat");
    const now = nowIso();
    const row = {
      id,
      shipmentId: shipment.id,
      r2Key: key,
      filename: file.name,
      mime: file.type || null,
      size: file.size,
      createdAt: now,
    };
    await db.insert(shipmentAttachments).values(row);
    saved.push(attachmentPublicMeta(row));
  }

  if (saved.length === 0) return c.json({ error: "No valid files uploaded" }, 400);
  return c.json({ attachments: saved }, 201);
});

shipmentsRouter.get("/:id", async (c) => {
  const user = mustUser(c);
  const db = c.get("db");
  const row = await db
    .select()
    .from(shipments)
    .where(eq(shipments.id, c.req.param("id")!))
    .get();
  if (!row) return c.json({ error: "Not found" }, 404);
  if (user.role !== "admin" && row.customerId !== user.id) {
    return c.json({ error: "Forbidden" }, 403);
  }
  const links = await db
    .select()
    .from(shipmentSampleLinks)
    .where(eq(shipmentSampleLinks.shipmentId, row.id))
    .all();
  const prodLinks = await db
    .select()
    .from(shipmentProductionLinks)
    .where(eq(shipmentProductionLinks.shipmentId, row.id))
    .all();
  const attachments = await db
    .select()
    .from(shipmentAttachments)
    .where(eq(shipmentAttachments.shipmentId, row.id))
    .orderBy(desc(shipmentAttachments.createdAt))
    .all();
  return c.json({
    shipment: row,
    sampleOrderIds: links.map((l) => l.sampleOrderId),
    productionOrderIds: prodLinks.map((l) => l.productionOrderId),
    attachments: attachments.map(attachmentPublicMeta),
  });
});

/** Admin creates shipment — sample order link optional */
shipmentsRouter.post("/", requireAdmin, async (c) => {
  const body = await c.req.json<{
    customerId?: string;
    carrier?: string;
    trackingNo?: string;
    shippedAt?: string;
    contentSummary?: string;
    shipTo?: string;
    status?: string;
    internalNote?: string;
    sampleOrderIds?: string[];
    productionOrderIds?: string[];
  }>();

  if (!body.customerId) return c.json({ error: "customerId required" }, 400);

  const id = newId("shp");
  const no = shipmentNo();
  const now = nowIso();

  await c.get("db").insert(shipments).values({
    id,
    shipmentNo: no,
    customerId: body.customerId,
    carrier: body.carrier || null,
    trackingNo: body.trackingNo || null,
    shippedAt: body.shippedAt || null,
    contentSummary: body.contentSummary || null,
    shipTo: body.shipTo || null,
    status: body.status || "preparing",
    internalNote: body.internalNote || null,
    createdAt: now,
    updatedAt: now,
  });

  for (const sampleOrderId of body.sampleOrderIds ?? []) {
    await c.get("db").insert(shipmentSampleLinks).values({
      shipmentId: id,
      sampleOrderId,
    });
  }
  for (const productionOrderId of body.productionOrderIds ?? []) {
    await c.get("db").insert(shipmentProductionLinks).values({
      shipmentId: id,
      productionOrderId,
    });
  }

  return c.json({ shipment: { id, shipmentNo: no } }, 201);
});

shipmentsRouter.patch("/:id", requireAdmin, async (c) => {
  const body = await c.req.json<{
    carrier?: string;
    trackingNo?: string;
    shippedAt?: string;
    contentSummary?: string;
    shipTo?: string;
    status?: string;
    internalNote?: string;
    sampleOrderIds?: string[];
    productionOrderIds?: string[];
  }>();

  const db = c.get("db");
  const id = c.req.param("id")!;
  const existing = await db.select().from(shipments).where(eq(shipments.id, id)).get();
  if (!existing) return c.json({ error: "Not found" }, 404);

  await db
    .update(shipments)
    .set({
      carrier: body.carrier ?? existing.carrier,
      trackingNo: body.trackingNo ?? existing.trackingNo,
      shippedAt: body.shippedAt ?? existing.shippedAt,
      contentSummary: body.contentSummary ?? existing.contentSummary,
      shipTo: body.shipTo ?? existing.shipTo,
      status: body.status ?? existing.status,
      internalNote: body.internalNote ?? existing.internalNote,
      updatedAt: nowIso(),
    })
    .where(eq(shipments.id, id));

  if (body.sampleOrderIds) {
    await db.delete(shipmentSampleLinks).where(eq(shipmentSampleLinks.shipmentId, id));
    for (const sampleOrderId of body.sampleOrderIds) {
      await db.insert(shipmentSampleLinks).values({ shipmentId: id, sampleOrderId });
    }
  }
  if (body.productionOrderIds) {
    await db
      .delete(shipmentProductionLinks)
      .where(eq(shipmentProductionLinks.shipmentId, id));
    for (const productionOrderId of body.productionOrderIds) {
      await db
        .insert(shipmentProductionLinks)
        .values({ shipmentId: id, productionOrderId });
    }
  }

  return c.json({ ok: true });
});

export default shipmentsRouter;
