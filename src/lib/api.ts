export type ApiUser = {
  id: string;
  email: string;
  role: "customer" | "admin";
  companyName: string | null;
  contactName: string | null;
  mustChangePassword: boolean;
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    credentials: "include",
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
  } & T;
  if (!res.ok) {
    throw new ApiError(res.status, data.error || res.statusText);
  }
  return data;
}

/** Multipart upload — do not set Content-Type (browser sets boundary). */
export async function apiUpload<T>(path: string, formData: FormData): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: "POST",
    body: formData,
    credentials: "include",
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
  } & T;
  if (!res.ok) {
    throw new ApiError(res.status, data.error || res.statusText);
  }
  return data;
}

export function attachmentDownloadUrl(
  kind: "designs" | "shipments",
  attachmentId: string,
): string {
  return `/api/${kind}/attachments/${attachmentId}/file`;
}

export function styleImageUrl(imageId: string): string {
  return `/api/orders/styles/images/${imageId}/file`;
}
