import { NextResponse } from "next/server";
import { requireAdmin } from "@/server/infrastructure/auth/jwt";
import { query, queryOne } from "@/server/infrastructure/postgres/db";
import { handleApiError } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const summary = await queryOne<{
      gross_revenue: string;
      settled_orders: number;
      pending_orders: number;
      total_entitlements: number;
      avg_order_value: string;
    }>(`
      SELECT
        COALESCE(SUM(CASE WHEN status = 'Settled' THEN total_idr ELSE 0 END), 0)::text AS gross_revenue,
        COUNT(*) FILTER (WHERE status = 'Settled')::int AS settled_orders,
        COUNT(*) FILTER (WHERE status = 'Pending')::int AS pending_orders,
        (SELECT COUNT(*)::int FROM entitlements WHERE revoked_at IS NULL) AS total_entitlements,
        COALESCE(ROUND(AVG(total_idr) FILTER (WHERE status = 'Settled')), 0)::text AS avg_order_value
      FROM orders
    `);

    const topScores = await query<{
      id: string;
      title: string;
      composer: string;
      price_idr: number;
      is_free: boolean;
      sold_count: number;
    }>(`
      SELECT
        s.id, s.title, s.composer, s.price_idr, s.is_free,
        COUNT(e.score_id)::int AS sold_count
      FROM scores s
      LEFT JOIN entitlements e ON e.score_id = s.id AND e.revoked_at IS NULL
      GROUP BY s.id
      ORDER BY sold_count DESC, s.catalog_no ASC
      LIMIT 5
    `);

    const monthlyRows = await query<{
      month: string;
      revenue: string;
      orders: number;
    }>(`
      WITH months AS (
        SELECT generate_series(
          date_trunc('month', NOW()) - interval '5 months',
          date_trunc('month', NOW()),
          interval '1 month'
        ) AS month_start
      )
      SELECT
        to_char(m.month_start, 'Mon') AS month,
        COALESCE(SUM(CASE WHEN o.status = 'Settled' THEN o.total_idr ELSE 0 END), 0)::text AS revenue,
        COUNT(o.id) FILTER (WHERE o.status = 'Settled')::int AS orders
      FROM months m
      LEFT JOIN orders o
        ON date_trunc('month', o.created_at) = m.month_start
      GROUP BY m.month_start
      ORDER BY m.month_start ASC
    `);

    return NextResponse.json(
      {
        grossRevenue: Number(summary?.gross_revenue ?? 0),
        settledOrders: summary?.settled_orders ?? 0,
        pendingOrders: summary?.pending_orders ?? 0,
        totalEntitlements: summary?.total_entitlements ?? 0,
        avgOrderValue: Number(summary?.avg_order_value ?? 0),
        monthlyRevenue: monthlyRows.map((r) => ({
          month: r.month,
          revenue: Number(r.revenue),
          orders: r.orders,
        })),
        topScores: topScores.map((s) => ({
          id: s.id,
          title: s.title,
          composer: s.composer,
          priceIdr: s.price_idr,
          isFree: s.is_free,
          soldCount: s.sold_count,
        })),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return handleApiError(err, req);
  }
}
