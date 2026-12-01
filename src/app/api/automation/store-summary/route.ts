import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { UnauthorizedError } from "@/server/domain/errors";
import { queryOne } from "@/server/infrastructure/postgres/db";
import { handleApiError } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isValidAutomationSecret(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function GET(req: Request) {
  try {
    const provided = req.headers.get("x-solstave-webhook-secret")?.trim() ?? null;
    const expected = process.env.N8N_WEBHOOK_SECRET?.trim();

    if (!isValidAutomationSecret(provided, expected)) {
      throw new UnauthorizedError(
        "Invalid or missing automation webhook secret.",
        "invalid_automation_secret"
      );
    }

    const summary = await queryOne<{
      gross_revenue: string;
      settled_orders: number;
      pending_orders: number;
      total_entitlements: number;
      total_scores: number;
    }>(`
      SELECT
        COALESCE(SUM(CASE WHEN status = 'Settled' THEN total_idr ELSE 0 END), 0)::text AS gross_revenue,
        COUNT(*) FILTER (WHERE status = 'Settled')::int AS settled_orders,
        COUNT(*) FILTER (WHERE status = 'Pending')::int AS pending_orders,
        (SELECT COUNT(*)::int FROM entitlements WHERE revoked_at IS NULL) AS total_entitlements,
        (SELECT COUNT(*)::int FROM scores) AS total_scores
      FROM orders
    `);

    return NextResponse.json(
      {
        grossRevenue: Number(summary?.gross_revenue ?? 0),
        settledOrders: summary?.settled_orders ?? 0,
        pendingOrders: summary?.pending_orders ?? 0,
        totalEntitlements: summary?.total_entitlements ?? 0,
        totalScores: summary?.total_scores ?? 0,
        generatedAt: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return handleApiError(err, req);
  }
}
