import { NextResponse } from "next/server";
import { queryOne } from "@/server/infrastructure/postgres/db";
import { extractTraceFromRequest } from "@/server/infrastructure/observability/logger";
import { problemJson } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const trace = extractTraceFromRequest(req);
  try {
    const row = await queryOne<{ ok: number }>(`SELECT 1 AS ok`);
    if (row?.ok !== 1) {
      return problemJson(
        503,
        "service_unavailable",
        "Service Unavailable",
        "Database readiness check failed.",
        "/api/health",
        undefined,
        trace
      );
    }

    return NextResponse.json(
      {
        status: "ok",
        database: "up",
        timestamp: new Date().toISOString(),
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
          "X-Trace-Id": trace.traceId,
        },
      }
    );
  } catch {
    return problemJson(
      503,
      "service_unavailable",
      "Service Unavailable",
      "Database readiness check failed.",
      "/api/health",
      undefined,
      trace
    );
  }
}
