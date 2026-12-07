'use client';

/** Browser-side API client. Calls go to /api/* on the same origin so the httpOnly cookies ride along. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

let refreshing: Promise<boolean> | null = null;

async function refreshSession(): Promise<boolean> {
  refreshing ??= fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      setTimeout(() => (refreshing = null), 0);
    });
  return refreshing;
}

export async function api<T = unknown>(
  path: string,
  init: RequestInit & { json?: unknown } = {},
  retry = true,
): Promise<T> {
  const { json, headers, ...rest } = init;
  const res = await fetch(`/api${path}`, {
    credentials: 'include',
    ...rest,
    headers: {
      ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });

  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    if (await refreshSession()) return api<T>(path, init, false);
  }
  if (!res.ok) {
    let message = res.statusText;
    try {
      const body = await res.json();
      message = Array.isArray(body.message) ? body.message[0] : (body.message ?? message);
    } catch {
      /* not json */
    }
    throw new ApiError(res.status, message);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const fetcher = <T,>(path: string) => api<T>(path);

export interface MediaFile {
  id: string;
  name: string;
  mime: string;
  size: number;
  status: 'READY' | 'PROCESSING' | 'FAILED';
  kind: 'image' | 'video' | 'document';
  durationSec: number | null;
  width: number | null;
  height: number | null;
  url: string;
  thumbUrl: string | null;
}

/** Uploads with progress (0–100). Large videos can take a while on mobile data. */
export function upload(file: File, purpose: string, onProgress?: (pct: number) => void): Promise<MediaFile> {
  const send = () =>
    new Promise<{ status: number; body: string }>((resolve, reject) => {
      const form = new FormData();
      form.append('purpose', purpose);
      form.append('file', file);
      const xhr = new XMLHttpRequest();
      // Production: /api goes through Caddy straight to the API. Local dev sets NEXT_PUBLIC_API_URL so big
      // videos skip the Next.js dev proxy (it buffers bodies and times out after 30 s).
      xhr.open('POST', `${process.env.NEXT_PUBLIC_API_URL || '/api'}/files`);
      xhr.withCredentials = true;
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = () => resolve({ status: xhr.status, body: xhr.responseText });
      xhr.onerror = () => reject(new ApiError(0, 'Upload failed. Check your connection and try again.'));
      xhr.send(form);
    });
  return (async () => {
    let res = await send();
    if (res.status === 401 && (await refreshSession())) res = await send();
    let body: { message?: string | string[] } & Partial<MediaFile> = {};
    try {
      body = JSON.parse(res.body);
    } catch {
      /* not json */
    }
    if (res.status === 413) throw new ApiError(413, 'This file is too large');
    if (res.status < 200 || res.status >= 300) {
      const m = Array.isArray(body.message) ? body.message[0] : body.message;
      throw new ApiError(res.status, m ?? 'Upload failed');
    }
    return body as MediaFile;
  })();
}

export const formatBytes = (n: number) =>
  n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;

export const fileUrl = (id: string | null | undefined) => (id ? `/api/files/${id}` : null);
