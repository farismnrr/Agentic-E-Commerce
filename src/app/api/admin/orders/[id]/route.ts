import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/server/infrastructure/auth/jwt";
import {
  applyOrderStatusTransition,
  sendReceiptForOrder,
} from "@/server/application/orders";
import { handleApiError, parseJsonBody } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchOrderSchema = z
  .object({
    action: z.enum(["settle", "refund", "expire", "resend_email"]),
  })
  .strict();

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const body = await parseJsonBody(req, (data) => patchOrderSchema.parse(data));

    if (body.action === "resend_email") {
      await sendReceiptForOrder(id);
      return NextResponse.json({ orderId: id, emailSent: true });
    }

    const nextStatus =
      body.action === "settle"
        ? "Settled"
        : body.action === "refund"
          ? "Refunded"
          : "Expired";

    const result = await applyOrderStatusTransition({
      orderId: id,
      nextStatus,
      rejectInvalidTransition: true,
    });
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err, req);
  }
}
