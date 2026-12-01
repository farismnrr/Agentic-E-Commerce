import { NextResponse } from "next/server";
import { z } from "zod";
import { NotFoundError } from "@/server/domain/errors";
import { requireAdmin } from "@/server/infrastructure/auth/jwt";
import { queryOne } from "@/server/infrastructure/postgres/db";
import { handleApiError, parseJsonBody } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchCouponSchema = z
  .object({
    active: z.boolean(),
  })
  .strict();

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const body = await parseJsonBody(req, (data) => patchCouponSchema.parse(data));
    const row = await queryOne<{ id: string; active: boolean }>(
      `UPDATE coupons SET active = $2 WHERE id = $1 RETURNING id, active`,
      [id, body.active]
    );
    if (!row) throw new NotFoundError("Coupon not found.");
    return NextResponse.json(row);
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
      `DELETE FROM coupons WHERE id = $1 RETURNING id`,
      [id]
    );
    if (!row) throw new NotFoundError("Coupon not found.");
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return handleApiError(err, req);
  }
}
