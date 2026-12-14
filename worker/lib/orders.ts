import { eq } from "drizzle-orm";
import type { Db } from "../db";
import { productionOrderInstallments, productionOrders, settings } from "../db/schema";
import { newId, nowIso } from "./ids";
import { roundMoney } from "./money";

export type InstallmentTemplate = { label: string; percent: number };

export function productionOrderNo(date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  const suffix = crypto.randomUUID().slice(0, 4).toUpperCase();
  return `PO-${y}${m}${d}-${suffix}`;
}

export function parseJsonArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw) as unknown;
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}

export async function loadInstallmentTemplate(db: Db): Promise<InstallmentTemplate[]> {
  const row = await db
    .select()
    .from(settings)
    .where(eq(settings.key, "default_installment_template"))
    .get();
  if (!row?.value) {
    return [
      { label: "Deposit", percent: 30 },
      { label: "Balance", percent: 70 },
    ];
  }
  try {
    const parsed = JSON.parse(row.value) as InstallmentTemplate[];
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    /* fall through */
  }
  return [
    { label: "Deposit", percent: 30 },
    { label: "Balance", percent: 70 },
  ];
}

export function buildInstallmentsFromTotal(
  totalUsd: number,
  template: InstallmentTemplate[],
): Array<{
  seq: number;
  label: string;
  percent: number;
  amountUsd: number;
}> {
  const items = template.map((t, i) => ({
    seq: i + 1,
    label: t.label,
    percent: t.percent,
    amountUsd: roundMoney((totalUsd * t.percent) / 100),
  }));
  // Fix rounding drift on last installment
  if (items.length > 0) {
    const sumExceptLast = items.slice(0, -1).reduce((s, x) => s + x.amountUsd, 0);
    items[items.length - 1]!.amountUsd = roundMoney(totalUsd - sumExceptLast);
  }
  return items;
}

export async function recalcOrderPaymentStatus(db: Db, orderId: string): Promise<string> {
  const rows = await db
    .select()
    .from(productionOrderInstallments)
    .where(eq(productionOrderInstallments.orderId, orderId))
    .all();

  let paymentStatus = "unpaid";
  if (rows.length === 0) {
    paymentStatus = "unpaid";
  } else {
    const paid = rows.filter((r) => r.paymentStatus === "paid").length;
    if (paid === 0) paymentStatus = "unpaid";
    else if (paid === rows.length) paymentStatus = "paid";
    else paymentStatus = "partially_paid";

    const now = Date.now();
    const hasOverdue = rows.some(
      (r) =>
        r.paymentStatus !== "paid" &&
        r.dueDate &&
        new Date(r.dueDate).getTime() < now,
    );
    if (hasOverdue && paymentStatus !== "paid") paymentStatus = "overdue";
  }

  await db
    .update(productionOrders)
    .set({ paymentStatus, updatedAt: nowIso() })
    .where(eq(productionOrders.id, orderId));

  return paymentStatus;
}

export async function replaceInstallments(
  db: Db,
  orderId: string,
  totalUsd: number,
  template?: InstallmentTemplate[],
): Promise<void> {
  const tpl = template ?? (await loadInstallmentTemplate(db));
  const built = buildInstallmentsFromTotal(totalUsd, tpl);
  await db
    .delete(productionOrderInstallments)
    .where(eq(productionOrderInstallments.orderId, orderId));
  const now = nowIso();
  for (const item of built) {
    await db.insert(productionOrderInstallments).values({
      id: newId("pin"),
      orderId,
      seq: item.seq,
      label: item.label,
      percent: item.percent,
      amountUsd: item.amountUsd,
      payCurrency: "USD",
      fxRate: 1,
      amountPay: item.amountUsd,
      paymentStatus: "awaiting_payment",
      createdAt: now,
      updatedAt: now,
    });
  }
  await recalcOrderPaymentStatus(db, orderId);
}

export function sumQtyMatrix(
  matrix: Record<string, Record<string, number>> | undefined,
): number {
  if (!matrix) return 0;
  let total = 0;
  for (const color of Object.keys(matrix)) {
    const row = matrix[color] ?? {};
    for (const size of Object.keys(row)) {
      const q = Number(row[size] ?? 0);
      if (Number.isFinite(q) && q > 0) total += q;
    }
  }
  return total;
}
