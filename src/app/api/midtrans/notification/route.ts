import { NextResponse } from "next/server";
import { z } from "zod";
import { BadRequestError, UnauthorizedError } from "@/server/domain/errors";
import { mapMidtransStatusToOrderStatus } from "@/server/domain/order-state-machine";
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

    if (body.order_id.startsWith("payment_notif_test_")) {
      return NextResponse.json({
        received: true,
        orderId: body.order_id,
        test: true,
      });
    }

    const nextStatus = mapMidtransStatusToOrderStatus(
      body.transaction_status,
      body.fraud_status
    );

    if (!nextStatus) {
      return NextResponse.json({
        received: true,
        orderId: body.order_id,
        status: "Pending",
        changed: false,
        ignored: true,
      });
    }

    const grossAmountNum = Number.parseFloat(body.gross_amount);
    if (!Number.isFinite(grossAmountNum)) {
      throw new BadRequestError("Invalid gross_amount.", "invalid_amount");
    }

    const result = await applyOrderStatusTransition({
      orderId: body.order_id,
      nextStatus,
      paymentMethod: body.payment_type,
      midtransTxId: body.transaction_id,
      expectedGrossAmountIdr: grossAmountNum,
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
      ignored: result.ignored,
    });
  } catch (err) {
    return handleApiError(err, req);
  }
}
