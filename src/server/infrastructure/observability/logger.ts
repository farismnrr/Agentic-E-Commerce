import crypto from "node:crypto";
import { headers } from "next/headers";

export interface TraceContext {
  traceparent: string;
  traceId: string;
  spanId: string;
}

export const W3C_TRACEPARENT_RE =
  /^([0-9a-f]{2})-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/;

export function parseOrCreateTraceContext(rawTraceparent?: string | null): TraceContext {
  const normalized = rawTraceparent?.trim().toLowerCase() ?? "";
  const match = W3C_TRACEPARENT_RE.exec(normalized);
  if (match && !/^0+$/.test(match[2]) && !/^0+$/.test(match[3])) {
    return {
      traceparent: normalized,
      traceId: match[2],
      spanId: match[3],
    };
  }
  const traceId = crypto.randomBytes(16).toString("hex");
  const spanId = crypto.randomBytes(8).toString("hex");
  return {
    traceparent: `00-${traceId}-${spanId}-01`,
    traceId,
    spanId,
  };
}

export function extractTraceFromRequest(req: Request): TraceContext {
  return parseOrCreateTraceContext(req.headers.get("traceparent"));
}

export async function getActiveTraceContext(): Promise<TraceContext> {
  try {
    const headerList = await headers();
    const tp = headerList.get("traceparent");
    if (tp) return parseOrCreateTraceContext(tp);
  } catch {
    // Outside request scope (e.g., CLI seed/migrate scripts)
  }
  return parseOrCreateTraceContext(null);
}

export type LogLevel = "INFO" | "WARN" | "ERROR";

export interface StructuredLogInput {
  level: LogLevel;
  trace?: TraceContext;
  category: "HTTP_REQUEST" | "APPLICATION_FAULT" | "DATABASE" | "SECURITY_AUDIT";
  action: string;
  message: string;
  http?: {
    method: string;
    path: string;
    statusCode: number;
  };
  db?: {
    durationMs?: number;
    statement?: string;
  };
  error?: {
    name: string;
    message: string;
    stack?: string;
  };
}

function emitIsoLog(entry: StructuredLogInput): void {
  const payload = {
    timestamp: new Date().toISOString(), // ISO 8601 UTC
    level: entry.level,
    traceId: entry.trace?.traceId,
    spanId: entry.trace?.spanId,
    traceparent: entry.trace?.traceparent,
    service: {
      name: "solstave-web",
      environment: process.env.NODE_ENV || "development",
    },
    event: {
      category: entry.category,
      action: entry.action,
    },
    message: entry.message,
    ...(entry.http ? { http: entry.http } : {}),
    ...(entry.db ? { db: entry.db } : {}),
    ...(entry.error ? { error: entry.error } : {}),
  };

  const line = JSON.stringify(payload);
  if (entry.level === "ERROR") {
    console.error(line);
  } else if (entry.level === "WARN") {
    console.warn(line);
  } else {
    console.info(line);
  }
}

export function logInfo(input: Omit<StructuredLogInput, "level">): void {
  emitIsoLog({ ...input, level: "INFO" });
}

export function logWarn(input: Omit<StructuredLogInput, "level">): void {
  emitIsoLog({ ...input, level: "WARN" });
}

export function logError(input: Omit<StructuredLogInput, "level">): void {
  emitIsoLog({ ...input, level: "ERROR" });
}
