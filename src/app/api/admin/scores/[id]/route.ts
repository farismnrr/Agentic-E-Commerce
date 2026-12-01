import { NextResponse } from "next/server";
import { z } from "zod";
import { NotFoundError } from "@/server/domain/errors";
import { requireAdmin } from "@/server/infrastructure/auth/jwt";
import { queryOne } from "@/server/infrastructure/postgres/db";
import { getScoreById } from "@/server/infrastructure/postgres/repositories";
import { embedTexts, toPgVectorLiteral } from "@/server/infrastructure/voyage/embeddings";
import { handleApiError, parseJsonBody } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchScoreSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    composer: z.string().trim().min(1).max(120).optional(),
    arranger: z.string().trim().max(120).optional(),
    era: z.string().trim().max(80).optional(),
    instrument: z.string().trim().min(1).max(80).optional(),
    difficulty: z.enum(["Beginner", "Intermediate", "Advanced", "Concert"]).optional(),
    keySignature: z.string().trim().min(1).max(40).optional(),
    tempoBpm: z.number().int().min(30).max(260).optional(),
    pages: z.number().int().min(1).max(500).optional(),
    priceIdr: z.number().int().min(0).max(10_000_000).optional(),
    description: z.string().trim().min(1).max(2000).optional(),
    editionNotes: z.string().trim().max(2000).optional(),
  })
  .strict();

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const existing = await getScoreById(id);
    if (!existing) throw new NotFoundError(`Score "${id}" was not found.`);

    const body = await parseJsonBody(req, (data) => patchScoreSchema.parse(data));
    const next = {
      title: body.title ?? existing.title,
      composer: body.composer ?? existing.composer,
      arranger: body.arranger ?? existing.arranger,
      era: body.era ?? existing.era,
      instrument: body.instrument ?? existing.instrument,
      difficulty: body.difficulty ?? existing.difficulty,
      keySignature: body.keySignature ?? existing.keySignature,
      tempoBpm: body.tempoBpm ?? existing.tempoBpm,
      pages: body.pages ?? existing.pages,
      priceIdr: body.priceIdr ?? existing.priceIdr,
      description: body.description ?? existing.description,
      editionNotes: body.editionNotes ?? existing.editionNotes,
    };

    const [embedding] = await embedTexts(
      [
        `${next.title} | ${next.composer} | ${next.era} | ${next.instrument} | ${next.difficulty} | ${next.keySignature} | ${next.description}`,
      ],
      "document"
    );

    await queryOne(
      `UPDATE scores
       SET title = $2, composer = $3, arranger = $4, era = $5, instrument = $6,
           difficulty = $7, key_signature = $8, tempo_bpm = $9, pages = $10,
           price_idr = $11, is_free = $12, description = $13, edition_notes = $14,
           embedding = $15::vector, updated_at = NOW()
       WHERE id = $1
       RETURNING id`,
      [
        id,
        next.title,
        next.composer,
        next.arranger,
        next.era,
        next.instrument,
        next.difficulty,
        next.keySignature,
        next.tempoBpm,
        next.pages,
        next.priceIdr,
        next.priceIdr === 0,
        next.description,
        next.editionNotes,
        toPgVectorLiteral(embedding),
      ]
    );

    const updated = await getScoreById(id);
    return NextResponse.json({ score: updated });
  } catch (err) {
    return handleApiError(err, req);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const row = await queryOne<{ id: string }>(
      `DELETE FROM scores WHERE id = $1 RETURNING id`,
      [id]
    );
    if (!row) throw new NotFoundError(`Score "${id}" was not found.`);
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return handleApiError(err, req);
  }
}
