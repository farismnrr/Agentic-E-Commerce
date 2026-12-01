import { NextResponse } from "next/server";
import { NotFoundError } from "@/server/domain/errors";
import { requireAuth } from "@/server/infrastructure/auth/jwt";
import { query, queryOne } from "@/server/infrastructure/postgres/db";
import { handleApiError } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ scoreId: string }> }
) {
  try {
    const user = await requireAuth();
    const { scoreId } = await context.params;
    const exists = await queryOne<{ id: string }>(`SELECT id FROM scores WHERE id = $1`, [
      scoreId,
    ]);
    if (!exists) {
      throw new NotFoundError(`Score "${scoreId}" was not found.`);
    }

    await query(
      `INSERT INTO saved_scores (user_id, score_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [user.id, scoreId]
    );
    return NextResponse.json({ saved: true }, { status: 201 });
  } catch (err) {
    return handleApiError(err, req);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ scoreId: string }> }
) {
  try {
    const user = await requireAuth();
    const { scoreId } = await context.params;
    await query(`DELETE FROM saved_scores WHERE user_id = $1 AND score_id = $2`, [
      user.id,
      scoreId,
    ]);
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return handleApiError(err, req);
  }
}
