import { NextResponse } from "next/server";
import { z } from "zod";
import { ConflictError } from "@/server/domain/errors";
import { requireAdmin } from "@/server/infrastructure/auth/jwt";
import { query, queryOne } from "@/server/infrastructure/postgres/db";
import { handleApiError, parseJsonBody } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createCouponSchema = z
  .object({
    code: z.string().trim().min(2).max(40),
    discountPercent: z.number().int().min(1).max(95),
    description: z.string().trim().max(200).optional(),
  })
  .strict();

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const rows = await query<{
      id: string;
      code: string;
      discount_percent: number;
      active: boolean;
      usage_count: number;
      description: string;
    }>(`SELECT id, code, discount_percent, active, usage_count, description FROM coupons ORDER BY created_at DESC`);

    return NextResponse.json({
      coupons: rows.map((c) => ({
        id: c.id,
        code: c.code,
        discountPercent: c.discount_percent,
        active: c.active,
        usageCount: c.usage_count,
        description: c.description,
      })),
    });
  } catch (err) {
    return handleApiError(err, req);
  }
}

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = await parseJsonBody(req, (data) => createCouponSchema.parse(data));
    const code = body.code.toUpperCase();
    const existing = await queryOne<{ id: string }>(`SELECT id FROM coupons WHERE code = $1`, [
      code,
    ]);
    if (existing) {
      throw new ConflictError(`Coupon "${code}" already exists.`);
    }

    const row = await queryOne<{
      id: string;
      code: string;
      discount_percent: number;
      active: boolean;
      usage_count: number;
      description: string;
    }>(
      `INSERT INTO coupons (code, discount_percent, active, description)
       VALUES ($1, $2, true, $3)
       RETURNING id, code, discount_percent, active, usage_count, description`,
      [code, body.discountPercent, body.description ?? "Store discount code"]
    );

    return NextResponse.json(
      {
        coupon: row && {
          id: row.id,
          code: row.code,
          discountPercent: row.discount_percent,
          active: row.active,
          usageCount: row.usage_count,
          description: row.description,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, req);
  }
}
