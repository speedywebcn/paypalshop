import { Hono } from "hono";
import { asc, desc, eq } from "drizzle-orm";
import type { Db } from "../db";
import type { AppEnv } from "../types";
import {
  productionOrderInstallments,
  productionOrderQtyLines,
  productionOrderStyleImages,
  productionOrderStyles,
  productionOrders,
} from "../db/schema";
import { mustUser, requireAuth, requireAdmin } from "../lib/auth";
import { newId, nowIso } from "../lib/ids";
import {
  parseJsonArray,
  productionOrderNo,
  recalcOrderPaymentStatus,
  replaceInstallments,
  sumQtyMatrix,
} from "../lib/orders";
import {
  MAX_UPLOAD_BYTES,
  attachmentPublicMeta,
  isAllowedMime,
  isResponse,
  requireFiles,
} from "../lib/r2";
import { roundMoney } from "../lib/money";

type StyleInput = {
  styleName?: string;
  clientStyleNo?: string;
  colors?: string[];
  sizes?: string[];
  qtyMatrix?: Record<string, Record<string, number>>;
  unitPriceUsd?: number | null;
};

function styleUnitPrice(raw: number | null | undefined): number | null {
  if (raw == null) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return roundMoney(n);
}

function styleGoodsAmount(st: StyleInput): number {
  const price = styleUnitPrice(st.unitPriceUsd);
  if (price == null) return 0;
  return roundMoney(price * sumQtyMatrix(st.qtyMatrix));
}

const orders = new Hono<AppEnv>();

orders.use("*", requireAuth);

function styleObjectKey(customerId: string, orderId: string, styleId: string, filename: string) {
  const safe = filename.replace(/[/\\]/g, "_").slice(0, 160) || "file";
  return `orders/${customerId}/${orderId}/${styleId}/${newId("f")}_${safe}`;
}

async function loadOrderBundle(db: Db, orderId: string) {
  const order = await db
    .select()
    .from(productionOrders)
    .where(eq(productionOrders.id, orderId))
    .get();
  if (!order) return null;

  const styles = await db
    .select()
    .from(productionOrderStyles)
    .where(eq(productionOrderStyles.orderId, orderId))
    .orderBy(asc(productionOrderStyles.sortOrder))
    .all();

  const stylePayload = [];
  let totalPcs = 0;
  for (const st of styles) {
    const lines = await db
      .select()
      .from(productionOrderQtyLines)
      .where(eq(productionOrderQtyLines.styleId, st.id))
      .all();
    const images = await db
      .select()
      .from(productionOrderStyleImages)
      .where(eq(productionOrderStyleImages.styleId, st.id))
      .all();
    const qtyMatrix: Record<string, Record<string, number>> = {};
    for (const line of lines) {
      if (!qtyMatrix[line.color]) qtyMatrix[line.color] = {};
      qtyMatrix[line.color]![line.size] = line.qty;
      totalPcs += line.qty;
    }
    const pcs = lines.reduce((s, l) => s + l.qty, 0);
    const unitPriceUsd = st.unitPriceUsd ?? null;
    stylePayload.push({
      id: st.id,
      styleName: st.styleName,
      clientStyleNo: st.clientStyleNo,
      colors: parseJsonArray(st.colorsJson),
      sizes: parseJsonArray(st.sizesJson),
      qtyMatrix,
      totalPcs: pcs,
      unitPriceUsd,
      lineAmountUsd: unitPriceUsd != null ? roundMoney(unitPriceUsd * pcs) : null,
      images: images.map(attachmentPublicMeta),
    });
  }

  const installments = await db
    .select()
    .from(productionOrderInstallments)
    .where(eq(productionOrderInstallments.orderId, orderId))
    .orderBy(asc(productionOrderInstallments.seq))
    .all();

  const goodsTotalUsd = roundMoney(
    stylePayload.reduce((s, st) => s + (st.lineAmountUsd ?? 0), 0),
  );
  return { order, styles: stylePayload, installments, totalPcs, goodsTotalUsd };
}

async function insertStyles(db: Db, orderId: string, styles: StyleInput[]) {
  let sort = 0;
  for (const st of styles) {
    if (!st.styleName?.trim()) continue;
    const colors = (st.colors ?? []).map((c) => c.trim()).filter(Boolean);
    const sizes = (st.sizes ?? []).map((s) => s.trim()).filter(Boolean);
    const styleId = newId("pst");
    await db.insert(productionOrderStyles).values({
      id: styleId,
      orderId,
      styleName: st.styleName.trim(),
      clientStyleNo: st.clientStyleNo?.trim() || null,
      colorsJson: JSON.stringify(colors),
      sizesJson: JSON.stringify(sizes),
      unitPriceUsd: styleUnitPrice(st.unitPriceUsd),
      sortOrder: sort++,
      createdAt: nowIso(),
    });

    const matrix = st.qtyMatrix ?? {};
    for (const color of colors) {
      for (const size of sizes) {
        const qty = Number(matrix[color]?.[size] ?? 0);
        if (!Number.isFinite(qty) || qty <= 0) continue;
        await db.insert(productionOrderQtyLines).values({
          id: newId("pql"),
          styleId,
          color,
          size,
          qty: Math.floor(qty),
        });
      }
    }
  }
}

orders.get("/", async (c) => {
  const user = mustUser(c);
  const db = c.get("db");
  const rows =
    user.role === "admin"
      ? await db.select().from(productionOrders).orderBy(desc(productionOrders.createdAt)).all()
      : await db
          .select()
          .from(productionOrders)
          .where(eq(productionOrders.customerId, user.id))
          .orderBy(desc(productionOrders.createdAt))
          .all();

  // Hide pure drafts from customers that aren't theirs... already filtered by customer
  const visible =
    user.role === "admin"
      ? rows
      : rows.filter((r) => r.status !== "draft" || r.createdBy === user.id);

  return c.json({ orders: visible });
});

orders.get("/styles/images/:imageId/file", async (c) => {
  const user = mustUser(c);
  const db = c.get("db");
  const files = requireFiles(c);
  if (isResponse(files)) return files;

  const img = await db
    .select()
    .from(productionOrderStyleImages)
    .where(eq(productionOrderStyleImages.id, c.req.param("imageId")!))
    .get();
  if (!img) return c.json({ error: "Not found" }, 404);

  const style = await db
    .select()
    .from(productionOrderStyles)
    .where(eq(productionOrderStyles.id, img.styleId))
    .get();
  if (!style) return c.json({ error: "Not found" }, 404);
  const order = await db
    .select()
    .from(productionOrders)
    .where(eq(productionOrders.id, style.orderId))
    .get();
  if (!order) return c.json({ error: "Not found" }, 404);
  if (user.role !== "admin" && order.customerId !== user.id) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const obj = await files.get(img.r2Key);
  if (!obj) return c.json({ error: "File missing" }, 404);
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set(
    "Content-Disposition",
    `inline; filename*=UTF-8''${encodeURIComponent(img.filename)}`,
  );
  if (img.mime) headers.set("Content-Type", img.mime);
  return new Response(obj.body, { headers });
});

orders.get("/:id", async (c) => {
  const user = mustUser(c);
  const bundle = await loadOrderBundle(c.get("db"), c.req.param("id")!);
  if (!bundle) return c.json({ error: "Not found" }, 404);
  if (user.role !== "admin" && bundle.order.customerId !== user.id) {
    return c.json({ error: "Forbidden" }, 403);
  }
  return c.json(bundle);
});

orders.post("/", async (c) => {
  const user = mustUser(c);
  const db = c.get("db");
  const body = await c.req.json<{
    customerId?: string;
    sampleOrderId?: string | null;
    quoteId?: string | null;
    shipTo?: string;
    targetDelivery?: string;
    notes?: string;
    internalNote?: string;
    styles?: StyleInput[];
    submit?: boolean;
    status?: string;
    totalAmountUsd?: number;
  }>();

  const customerId =
    user.role === "admin" && body.customerId ? body.customerId : user.id;

  const styles = body.styles ?? [];
  if (styles.filter((s) => s.styleName?.trim()).length === 0) {
    return c.json({ error: "At least one style is required" }, 400);
  }

  let totalPcs = 0;
  for (const st of styles) totalPcs += sumQtyMatrix(st.qtyMatrix);
  if (totalPcs <= 0) {
    return c.json({ error: "Total quantity must be greater than 0" }, 400);
  }

  const id = newId("po");
  const now = nowIso();
  let status = "submitted";
  if (body.submit === false) status = "draft";
  if (user.role === "admin" && body.status) status = body.status;
  if (user.role === "admin" && body.submit !== false && !body.status) {
    status = "confirmed";
  }

  const goodsTotalUsd = roundMoney(styles.reduce((s, st) => s + styleGoodsAmount(st), 0));
  const totalAmountUsd =
    body.totalAmountUsd != null && body.totalAmountUsd >= 0
      ? roundMoney(body.totalAmountUsd)
      : goodsTotalUsd > 0
        ? goodsTotalUsd
        : null;

  await db.insert(productionOrders).values({
    id,
    orderNo: productionOrderNo(),
    customerId,
    sampleOrderId: body.sampleOrderId || null,
    quoteId: body.quoteId || null,
    status,
    paymentStatus: "unpaid",
    totalAmountUsd,
    currency: "USD",
    shipTo: body.shipTo || null,
    targetDelivery: body.targetDelivery || null,
    notes: body.notes || null,
    internalNote: user.role === "admin" ? body.internalNote || null : null,
    createdBy: user.id,
    createdAt: now,
    updatedAt: now,
  });

  await insertStyles(db, id, styles);

  if (user.role === "admin" && totalAmountUsd != null && totalAmountUsd > 0) {
    await replaceInstallments(db, id, totalAmountUsd);
  }

  const bundle = await loadOrderBundle(db, id);
  return c.json(bundle, 201);
});

orders.put("/:id", async (c) => {
  const user = mustUser(c);
  const db = c.get("db");
  const id = c.req.param("id")!;
  const existing = await db
    .select()
    .from(productionOrders)
    .where(eq(productionOrders.id, id))
    .get();
  if (!existing) return c.json({ error: "Not found" }, 404);

  const isOwner = existing.customerId === user.id;
  const isAdmin = user.role === "admin";
  if (!isAdmin && !isOwner) return c.json({ error: "Forbidden" }, 403);

  // Customers may only edit draft/submitted
  if (!isAdmin && !["draft", "submitted"].includes(existing.status)) {
    return c.json({ error: "Order can no longer be edited" }, 400);
  }

  const body = await c.req.json<{
    sampleOrderId?: string | null;
    quoteId?: string | null;
    shipTo?: string;
    targetDelivery?: string;
    notes?: string;
    internalNote?: string;
    styles?: StyleInput[];
    submit?: boolean;
    status?: string;
  }>();

  let status = existing.status;
  if (!isAdmin && body.submit) status = "submitted";
  if (isAdmin && body.status) status = body.status;

  await db
    .update(productionOrders)
    .set({
      sampleOrderId:
        body.sampleOrderId !== undefined ? body.sampleOrderId || null : existing.sampleOrderId,
      quoteId: body.quoteId !== undefined ? body.quoteId || null : existing.quoteId,
      shipTo: body.shipTo ?? existing.shipTo,
      targetDelivery: body.targetDelivery ?? existing.targetDelivery,
      notes: body.notes ?? existing.notes,
      internalNote: isAdmin
        ? (body.internalNote ?? existing.internalNote)
        : existing.internalNote,
      status,
      updatedAt: nowIso(),
    })
    .where(eq(productionOrders.id, id));

  if (body.styles) {
    const oldStyles = await db
      .select()
      .from(productionOrderStyles)
      .where(eq(productionOrderStyles.orderId, id))
      .all();
    for (const st of oldStyles) {
      await db
        .delete(productionOrderQtyLines)
        .where(eq(productionOrderQtyLines.styleId, st.id));
      await db
        .delete(productionOrderStyleImages)
        .where(eq(productionOrderStyleImages.styleId, st.id));
    }
    await db.delete(productionOrderStyles).where(eq(productionOrderStyles.orderId, id));
    await insertStyles(db, id, body.styles);
    const goodsTotalUsd = roundMoney(
      body.styles.reduce((s, st) => s + styleGoodsAmount(st), 0),
    );
    if (goodsTotalUsd > 0) {
      await db
        .update(productionOrders)
        .set({ totalAmountUsd: goodsTotalUsd, updatedAt: nowIso() })
        .where(eq(productionOrders.id, id));
    }
  }

  const bundle = await loadOrderBundle(db, id);
  return c.json(bundle);
});

/** Admin: set total + regenerate installments from template */
orders.patch("/:id/pricing", requireAdmin, async (c) => {
  const db = c.get("db");
  const id = c.req.param("id")!;
  const existing = await db
    .select()
    .from(productionOrders)
    .where(eq(productionOrders.id, id))
    .get();
  if (!existing) return c.json({ error: "Not found" }, 404);

  const body = await c.req.json<{
    totalAmountUsd?: number;
    status?: string;
    rebuildInstallments?: boolean;
  }>();

  if (body.totalAmountUsd == null || !(body.totalAmountUsd >= 0)) {
    return c.json({ error: "totalAmountUsd required" }, 400);
  }

  const total = roundMoney(body.totalAmountUsd);
  await db
    .update(productionOrders)
    .set({
      totalAmountUsd: total,
      status: body.status ?? existing.status,
      updatedAt: nowIso(),
    })
    .where(eq(productionOrders.id, id));

  if (body.rebuildInstallments !== false) {
    await replaceInstallments(db, id, total);
  }

  return c.json(await loadOrderBundle(db, id));
});

/** Admin: replace installment plan manually */
orders.put("/:id/installments", requireAdmin, async (c) => {
  const db = c.get("db");
  const id = c.req.param("id")!;
  const existing = await db
    .select()
    .from(productionOrders)
    .where(eq(productionOrders.id, id))
    .get();
  if (!existing) return c.json({ error: "Not found" }, 404);

  const body = await c.req.json<{
    installments?: Array<{
      id?: string;
      seq: number;
      label: string;
      percent?: number | null;
      amountUsd: number;
      paymentStatus?: string;
      dueDate?: string | null;
      internalNote?: string | null;
    }>;
  }>();

  const items = body.installments ?? [];
  if (items.length === 0) return c.json({ error: "installments required" }, 400);

  await db
    .delete(productionOrderInstallments)
    .where(eq(productionOrderInstallments.orderId, id));

  const now = nowIso();
  let sum = 0;
  for (const item of items) {
    const amountUsd = roundMoney(item.amountUsd);
    sum += amountUsd;
    await db.insert(productionOrderInstallments).values({
      id: item.id || newId("pin"),
      orderId: id,
      seq: item.seq,
      label: item.label,
      percent: item.percent ?? null,
      amountUsd,
      payCurrency: "USD",
      fxRate: 1,
      amountPay: amountUsd,
      paymentStatus: item.paymentStatus || "awaiting_payment",
      dueDate: item.dueDate || null,
      paidAt: item.paymentStatus === "paid" ? now : null,
      internalNote: item.internalNote || null,
      createdAt: now,
      updatedAt: now,
    });
  }

  await db
    .update(productionOrders)
    .set({
      totalAmountUsd: roundMoney(sum),
      updatedAt: now,
    })
    .where(eq(productionOrders.id, id));

  await recalcOrderPaymentStatus(db, id);
  return c.json(await loadOrderBundle(db, id));
});

orders.patch("/:id/installments/:instId", requireAdmin, async (c) => {
  const db = c.get("db");
  const orderId = c.req.param("id")!;
  const instId = c.req.param("instId")!;
  const inst = await db
    .select()
    .from(productionOrderInstallments)
    .where(eq(productionOrderInstallments.id, instId))
    .get();
  if (!inst || inst.orderId !== orderId) return c.json({ error: "Not found" }, 404);

  const body = await c.req.json<{
    amountUsd?: number;
    paymentStatus?: string;
    dueDate?: string | null;
    internalNote?: string | null;
    label?: string;
  }>();

  const now = nowIso();
  const amountUsd =
    body.amountUsd != null ? roundMoney(body.amountUsd) : inst.amountUsd;
  const paymentStatus = body.paymentStatus ?? inst.paymentStatus;

  await db
    .update(productionOrderInstallments)
    .set({
      amountUsd,
      amountPay: amountUsd,
      paymentStatus,
      dueDate: body.dueDate !== undefined ? body.dueDate : inst.dueDate,
      internalNote:
        body.internalNote !== undefined ? body.internalNote : inst.internalNote,
      label: body.label ?? inst.label,
      paidAt: paymentStatus === "paid" ? now : null,
      updatedAt: now,
    })
    .where(eq(productionOrderInstallments.id, instId));

  await recalcOrderPaymentStatus(db, orderId);
  return c.json(await loadOrderBundle(db, orderId));
});

orders.patch("/:id/status", requireAdmin, async (c) => {
  const db = c.get("db");
  const id = c.req.param("id")!;
  const body = await c.req.json<{ status?: string }>();
  if (!body.status) return c.json({ error: "status required" }, 400);
  const existing = await db
    .select()
    .from(productionOrders)
    .where(eq(productionOrders.id, id))
    .get();
  if (!existing) return c.json({ error: "Not found" }, 404);
  await db
    .update(productionOrders)
    .set({ status: body.status, updatedAt: nowIso() })
    .where(eq(productionOrders.id, id));
  return c.json(await loadOrderBundle(db, id));
});

orders.post("/:id/styles/:styleId/images", async (c) => {
  const user = mustUser(c);
  const db = c.get("db");
  const files = requireFiles(c);
  if (isResponse(files)) return files;

  const orderId = c.req.param("id")!;
  const styleId = c.req.param("styleId")!;
  const order = await db
    .select()
    .from(productionOrders)
    .where(eq(productionOrders.id, orderId))
    .get();
  if (!order) return c.json({ error: "Not found" }, 404);
  if (user.role !== "admin" && order.customerId !== user.id) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const style = await db
    .select()
    .from(productionOrderStyles)
    .where(eq(productionOrderStyles.id, styleId))
    .get();
  if (!style || style.orderId !== orderId) return c.json({ error: "Style not found" }, 404);

  const body = await c.req.parseBody({ all: true });
  const raw = body.file;
  const fileList = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const uploads = fileList.filter((f): f is File => f instanceof File);
  if (uploads.length === 0) return c.json({ error: "file required" }, 400);

  const saved = [];
  for (const file of uploads) {
    if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
      return c.json({ error: "Invalid file size", filename: file.name }, 413);
    }
    if (!isAllowedMime(file.type)) {
      return c.json({ error: "File type not allowed", filename: file.name }, 415);
    }
    const key = styleObjectKey(order.customerId, order.id, style.id, file.name);
    await files.put(key, file.stream(), {
      httpMetadata: { contentType: file.type || "application/octet-stream" },
    });
    const row = {
      id: newId("poi"),
      styleId: style.id,
      r2Key: key,
      filename: file.name,
      mime: file.type || null,
      size: file.size,
      createdAt: nowIso(),
    };
    await db.insert(productionOrderStyleImages).values(row);
    saved.push(attachmentPublicMeta(row));
  }
  return c.json({ images: saved }, 201);
});

export default orders;
