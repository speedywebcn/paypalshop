export function newId(prefix?: string): string {
  const id = crypto.randomUUID().replace(/-/g, "");
  return prefix ? `${prefix}_${id}` : id;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function quoteNo(date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  const suffix = crypto.randomUUID().slice(0, 4).toUpperCase();
  return `Q-${y}${m}${d}-${suffix}`;
}

export function shipmentNo(date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  const suffix = crypto.randomUUID().slice(0, 4).toUpperCase();
  return `SH-${y}${m}${d}-${suffix}`;
}
