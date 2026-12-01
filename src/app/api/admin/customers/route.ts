import { NextResponse } from "next/server";
import { requireAdmin } from "@/server/infrastructure/auth/jwt";
import { query } from "@/server/infrastructure/postgres/db";
import { handleApiError } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const rows = await query<{
      id: string;
      name: string;
      email: string;
      order_count: number;
      total_spent: string;
      last_date: string | null;
    }>(`
      SELECT
        u.id, u.name, u.email,
        COUNT(o.id)::int AS order_count,
        COALESCE(SUM(CASE WHEN o.status = 'Settled' THEN o.total_idr ELSE 0 END), 0)::text AS total_spent,
        TO_CHAR(MAX(o.created_at), 'YYYY-MM-DD') AS last_date
      FROM users u
      LEFT JOIN orders o ON o.user_id = u.id
      WHERE u.role = 'customer'
      GROUP BY u.id
      ORDER BY MAX(o.created_at) DESC NULLS LAST, u.created_at DESC
    `);

    return NextResponse.json(
      {
        customers: rows.map((r) => ({
          id: r.id,
          name: r.name,
          email: r.email,
          orderCount: r.order_count,
          totalSpent: Number(r.total_spent),
          lastDate: r.last_date ?? "—",
        })),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return handleApiError(err, req);
  }
}
