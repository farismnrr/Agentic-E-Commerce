import { NextResponse } from "next/server";
import { z } from "zod";
import { UnauthorizedError } from "@/server/domain/errors";
import type { OrderStatus } from "@/server/domain/types";
import { verifyMidtransSignature } from "@/server/infrastructure/midtrans/client";
import { applyOrderStatusTransition } from "@/server/application/orders";
import { notifyN8nOrderSettled } from "@/server/infrastructure/n8n/webhook";
import { handleApiError, parseJsonBody } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const notificationSchema = z.object({
  order_id: z.string().min(1),
  status_code: z.string().min(1),
  gross_amount: z.string().min(1),
  signature_key: z.string().min(1),
  transaction_status: z.string().min(1),
  fraud_status: z.string().optional(),
  payment_type: z.string().optional(),
  transaction_id: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await parseJsonBody(req, (data) => notificationSchema.parse(data));

    const valid = verifyMidtransSignature({
      orderId: body.order_id,
      statusCode: body.status_code,
      grossAmount: body.gross_amount,
      signatureKey: body.signature_key,
    });

    if (!valid) {
      throw new UnauthorizedError("Invalid Midtrans webhook signature.", "invalid_signature");
    }

    const txStatus = body.transaction_status;
    let nextStatus: OrderStatus | null = null;

    if (txStatus === "settlement" || (txStatus === "capture" && body.fraud_status !== "deny")) {
      nextStatus = "Settled";
    } else if (txStatus === "expire" || txStatus === "cancel" || txStatus === "deny") {
      nextStatus = "Expired";
    } else if (txStatus === "refund" || txStatus === "partial_refund") {
      nextStatus = "Refunded";
    }

    if (!nextStatus) {
      return NextResponse.json({ received: true, orderId: body.order_id, status: "Pending" });
    }

    const result = await applyOrderStatusTransition({
      orderId: body.order_id,
      nextStatus,
      paymentMethod: body.payment_type,
      midtransTxId: body.transaction_id,
    });

    if (result.status === "Settled" && result.changed) {
      void notifyN8nOrderSettled({
        orderId: result.orderId,
        status: result.status,
        source: "midtrans_notification",
        paymentMethod: body.payment_type,
      });
    }

    return NextResponse.json({
      received: true,
      orderId: result.orderId,
      status: result.status,
      changed: result.changed,
    });
  } catch (err) {
    return handleApiError(err, req);
  }
}
