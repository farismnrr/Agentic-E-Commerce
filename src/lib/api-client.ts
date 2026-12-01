"use client";

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function createW3cTraceparent(): string {
  return `00-${randomHex(16)}-${randomHex(8)}-01`;
}

export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers ?? {});
  if (!headers.has("traceparent")) {
    headers.set("traceparent", createW3cTraceparent());
  }
  return fetch(input, { ...init, headers });
}

export async function readApiError(res: Response, fallback: string): Promise<string> {
  const body = (await res.json().catch(() => null)) as
    | { detail?: string; error?: string; traceId?: string }
    | null;
  const traceId = body?.traceId || res.headers.get("x-trace-id");

  if (res.status >= 500) {
    const base =
      res.status === 502 || res.status === 503 || res.status === 504
        ? "A temporary service issue occurred. Please try again shortly."
        : "Something went wrong on our side. Please try again in a moment.";
    return traceId ? `${base} (Ref: ${traceId.slice(0, 8)})` : base;
  }

  return body?.detail || body?.error || fallback;
}
