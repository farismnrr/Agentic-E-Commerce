import { NextResponse } from "next/server";
import { requireAuth } from "@/server/infrastructure/auth/jwt";
import { query } from "@/server/infrastructure/postgres/db";
import { listOrders, listScores } from "@/server/infrastructure/postgres/repositories";
import { handleApiError } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const [allScores, ownedRows, savedRows, orders] = await Promise.all([
      listScores({ userId: user.id }),
      query<{ score_id: string }>(
        `SELECT score_id FROM entitlements WHERE user_id = $1 AND revoked_at IS NULL`,
        [user.id]
      ),
      query<{ score_id: string }>(`SELECT score_id FROM saved_scores WHERE user_id = $1`, [
        user.id,
      ]),
      listOrders(user.id),
    ]);

    const ownedSet = new Set(ownedRows.map((r) => r.score_id));
    const savedSet = new Set(savedRows.map((r) => r.score_id));

    return NextResponse.json(
      {
        ownedScoreIds: Array.from(ownedSet),
        savedScoreIds: Array.from(savedSet),
        ownedScores: allScores.filter((s) => ownedSet.has(s.id)),
        savedScores: allScores.filter((s) => savedSet.has(s.id)),
        orders,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return handleApiError(err, req);
  }
}
