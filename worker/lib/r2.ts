import type { Context } from "hono";
import type { AppEnv } from "../types";
import { newId } from "./ids";

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB

const ALLOWED_PREFIXES = [
  "image/",
  "application/pdf",
  "application/zip",
  "application/x-zip-compressed",
  "application/vnd.",
  "text/plain",
  "text/csv",
];

export function requireFiles(c: Context<AppEnv>): R2Bucket | Response {
  const files = c.env.FILES;
  if (!files) {
    return c.json(
      { error: "R2 storage not configured", hint: "Bind FILES to bucket order-routy" },
      503,
    );
  }
  return files;
}

export function isResponse(value: R2Bucket | Response): value is Response {
  return value instanceof Response;
}

export function sanitizeFilename(name: string): string {
  const base = name.replace(/[/\\]/g, "_").replace(/[^\w.\- ()\u4e00-\u9fff]+/g, "_");
  const trimmed = base.slice(0, 180).trim() || "file";
  return trimmed;
}

export function isAllowedMime(mime: string | undefined | null): boolean {
  if (!mime) return true;
  const m = mime.toLowerCase();
  if (m === "application/octet-stream") return true;
  return ALLOWED_PREFIXES.some((p) => m.startsWith(p) || m === p);
}

export function designObjectKey(customerId: string, designId: string, filename: string): string {
  return `designs/${customerId}/${designId}/${newId("f")}_${sanitizeFilename(filename)}`;
}

export function shipmentObjectKey(
  customerId: string,
  shipmentId: string,
  filename: string,
): string {
  return `shipments/${customerId}/${shipmentId}/${newId("f")}_${sanitizeFilename(filename)}`;
}

export function attachmentPublicMeta(row: {
  id: string;
  filename: string;
  mime: string | null;
  size: number | null;
  createdAt: string;
}) {
  return {
    id: row.id,
    filename: row.filename,
    mime: row.mime,
    size: row.size,
    createdAt: row.createdAt,
  };
}
