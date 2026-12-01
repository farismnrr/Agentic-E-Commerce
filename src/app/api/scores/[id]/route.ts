import { NextResponse } from "next/server";
import { NotFoundError } from "@/server/domain/errors";
import { getOptionalSession } from "@/server/infrastructure/auth/jwt";
import { getScoreById, listScores } from "@/server/infrastructure/postgres/repositories";
import { handleApiError } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const session = await getOptionalSession();
    const score = await getScoreById(id, session?.id);
    if (!score) {
      throw new NotFoundError(`Score "${id}" was not found.`);
    }

    const sameCollection = score.collectionIds[0]
      ? await listScores({ collection: score.collectionIds[0], userId: session?.id })
      : [];
    const related = sameCollection.filter((s) => s.id !== score.id).slice(0, 4);

    return NextResponse.json({ score, related });
  } catch (err) {
    return handleApiError(err, req);
  }
}
