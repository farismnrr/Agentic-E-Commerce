import { NextResponse } from "next/server";
import { z } from "zod";
import { NotFoundError } from "@/server/domain/errors";
import { requireAdmin } from "@/server/infrastructure/auth/jwt";
import { queryOne, withTransaction } from "@/server/infrastructure/postgres/db";
import { handleApiError, parseJsonBody } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchProviderSchema = z
  .object({
    enabled: z.boolean(),
  })
  .strict();

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const body = await parseJsonBody(req, (data) => patchProviderSchema.parse(data));

    await withTransaction(async (client) => {
      if (body.enabled) {
        await client.query(`UPDATE ai_providers SET enabled = false`);
      }
      const res = await client.query(
        `UPDATE ai_providers SET enabled = $2 WHERE id = $1 RETURNING id`,
        [id, body.enabled]
      );
      if (res.rows.length === 0) {
        throw new NotFoundError("AI provider not found.");
      }
      await client.query(
        `UPDATE store_settings SET active_ai_provider = $1 WHERE id = 1`,
        [body.enabled ? id : null]
      );
    });

    return NextResponse.json({ id, enabled: body.enabled });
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
      `DELETE FROM ai_providers WHERE id = $1 RETURNING id`,
      [id]
    );
    if (!row) throw new NotFoundError("AI provider not found.");
    await queryOne(
      `UPDATE store_settings SET active_ai_provider = NULL WHERE id = 1 AND active_ai_provider = $1`,
      [id]
    );
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return handleApiError(err, req);
  }
}
