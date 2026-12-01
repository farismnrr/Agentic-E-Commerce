import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { DomainError, RateLimitError, UnprocessableError } from "@/server/domain/errors";
import {
  extractTraceFromRequest,
  logError,
  logWarn,
  type TraceContext,
} from "@/server/infrastructure/observability/logger";

function safe5xxDetail(status: number): string {
  if (status === 502 || status === 503 || status === 504) {
    return "A temporary service issue occurred. Please try again shortly.";
  }
  return "Something went wrong on our side. Please try again in a moment.";
}

export function problemJson(
  status: number,
  code: string,
  title: string,
  detail: string,
  instance: string,
  extra?: Record<string, unknown>,
  trace?: TraceContext
): NextResponse {
  const headers: Record<string, string> = {
    "Content-Type": "application/problem+json",
    "Cache-Control": "no-store",
  };
  if (trace) {
    headers["X-Trace-Id"] = trace.traceId;
    headers["traceparent"] = trace.traceparent;
  }

  return NextResponse.json(
    {
      type: `https://solstave.com/problems/${code}`,
      title,
      status,
      detail,
      instance,
      ...(trace ? { traceId: trace.traceId } : {}),
      ...extra,
    },
    { status, headers }
  );
}

export function handleApiError(err: unknown, req: Request): NextResponse {
  const instance = new URL(req.url).pathname;
  const trace = extractTraceFromRequest(req);

  if (err instanceof DomainError) {
    if (err.status >= 500) {
      logError({
        trace,
        category: "APPLICATION_FAULT",
        action: "HTTP_5XX_DOMAIN_ERROR",
        message: err.message,
        http: { method: req.method, path: instance, statusCode: err.status },
        error: {
          name: err.name,
          message: err.message,
          stack: err.stack,
        },
      });
      return problemJson(
        err.status,
        err.code,
        err.title,
        safe5xxDetail(err.status),
        instance,
        undefined,
        trace
      );
    }

    logWarn({
      trace,
      category: "HTTP_REQUEST",
      action: "HTTP_4XX_DOMAIN_ERROR",
      message: err.message,
      http: { method: req.method, path: instance, statusCode: err.status },
    });
    return problemJson(err.status, err.code, err.title, err.message, instance, undefined, trace);
  }

  if (err instanceof ZodError) {
    const detail = err.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ");
    logWarn({
      trace,
      category: "HTTP_REQUEST",
      action: "HTTP_422_VALIDATION_ERROR",
      message: detail,
      http: { method: req.method, path: instance, statusCode: 422 },
    });
    return problemJson(
      422,
      "validation_error",
      "Validation Failed",
      detail,
      instance,
      {
        errors: err.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
      trace
    );
  }

  // OWASP API8 & ISO 27001 A.8.15: Log full error + stack server-side with traceId, remap 5xx to safe client message
  logError({
    trace,
    category: "APPLICATION_FAULT",
    action: "HTTP_500_UNHANDLED",
    message: err instanceof Error ? err.message : "Unhandled server error",
    http: { method: req.method, path: instance, statusCode: 500 },
    error: {
      name: err instanceof Error ? err.name : "InternalServerError",
      message: err instanceof Error ? err.message : String(err),
      stack: err instanceof Error ? err.stack : undefined,
    },
  });

  return problemJson(
    500,
    "internal_error",
    "Internal Server Error",
    safe5xxDetail(500),
    instance,
    undefined,
    trace
  );
}

export async function parseJsonBody<T>(req: Request, parse: (data: unknown) => T): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new UnprocessableError("Request body must be valid JSON.", "invalid_json");
  }
  return parse(raw);
}

const globalForRateLimit = globalThis as unknown as {
  __solstaveRateLimits?: Map<string, { count: number; resetAt: number }>;
};

const rateLimits = globalForRateLimit.__solstaveRateLimits ?? new Map();
globalForRateLimit.__solstaveRateLimits = rateLimits;

export function enforceRateLimit(
  req: Request,
  bucket: string,
  maxRequests: number,
  windowMs: number
): void {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "local";
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const entry = rateLimits.get(key);

  if (!entry || entry.resetAt <= now) {
    rateLimits.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }

  if (entry.count >= maxRequests) {
    throw new RateLimitError(`Rate limit exceeded for ${bucket}. Try again later.`);
  }

  entry.count += 1;
}
