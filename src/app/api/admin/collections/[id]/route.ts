import { NextResponse } from "next/server";
import { z } from "zod";
import { NotFoundError } from "@/server/domain/errors";
import { requireAdmin } from "@/server/infrastructure/auth/jwt";
import { queryOne, withTransaction } from "@/server/infrastructure/postgres/db";
import { listCollections } from "@/server/infrastructure/postgres/repositories";
import { handleApiError, parseJsonBody } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchCollectionSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
    subtitle: z.string().trim().max(240).optional(),
    imageUrl: z.string().trim().min(1).max(300).optional(),
    featuredOnHome: z.boolean().optional(),
    span: z.enum(["md:col-span-2", "md:col-span-1"]).optional(),
    scoreIds: z.array(z.string().trim().min(1)).optional(),
  })
  .strict();

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const body = await parseJsonBody(req, (data) => patchCollectionSchema.parse(data));

    await withTransaction(async (client) => {
      const res = await client.query(
        `UPDATE collections
         SET title = COALESCE($2, title),
             subtitle = COALESCE($3, subtitle),
             image_key = COALESCE($4, image_key),
             featured_on_home = COALESCE($5, featured_on_home),
             span = COALESCE($6, span)
         WHERE id = $1
         RETURNING id`,
        [
          id,
          body.title ?? null,
          body.subtitle ?? null,
          body.imageUrl ?? null,
          body.featuredOnHome ?? null,
          body.span ?? null,
        ]
      );
      if (res.rows.length === 0) {
        throw new NotFoundError(`Collection "${id}" was not found.`);
      }

      if (body.scoreIds !== undefined) {
        await client.query(`DELETE FROM collection_scores WHERE collection_id = $1`, [id]);
        for (const scoreId of body.scoreIds) {
          await client.query(
            `INSERT INTO collection_scores (collection_id, score_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [id, scoreId]
          );
        }
      }
    });

    const collections = await listCollections();
    const updated = collections.find((c) => c.id === id);
    return NextResponse.json({ collection: updated });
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
      `DELETE FROM collections WHERE id = $1 RETURNING id`,
      [id]
    );
    if (!row) throw new NotFoundError(`Collection "${id}" was not found.`);
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return handleApiError(err, req);
  }
}
