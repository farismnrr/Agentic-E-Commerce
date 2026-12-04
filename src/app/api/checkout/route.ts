import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/server/infrastructure/auth/jwt";
import { createCheckoutOrder } from "@/server/application/orders";
import { handleApiError, parseJsonBody } from "@/server/infrastructure/http/rfc9457";
import { enforceDistributedRateLimit } from "@/server/infrastructure/http/rate-limit-postgres";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const checkoutSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            scoreId: z.string().trim().min(1).max(120),
            license: z.enum(["personal", "performance", "ensemble"]).optional().default("personal"),
          })
          .strict()
      )
      .min(1)
      .max(25),
    couponCode: z.string().trim().max(40).optional(),
  })
  .strict();

export async function POST(req: Request) {
  try {
    await enforceDistributedRateLimit(req, "checkout", 20, 60_000);
    const user = await requireAuth();
    const body = await parseJsonBody(req, (data) => checkoutSchema.parse(data));
    const result = await createCheckoutOrder({
      user,
      items: body.items,
      couponCode: body.couponCode,
    });
    return NextResponse.json(result, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return handleApiError(err, req);
  }
}
