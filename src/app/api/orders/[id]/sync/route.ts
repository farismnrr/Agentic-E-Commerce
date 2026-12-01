import { NextResponse } from "next/server";
import { ForbiddenError, NotFoundError } from "@/server/domain/errors";
import type { OrderStatus } from "@/server/domain/types";
import { requireAuth } from "@/server/infrastructure/auth/jwt";
import { queryOne } from "@/server/infrastructure/postgres/db";
import { getStoreSettingsRow } from "@/server/infrastructure/postgres/repositories";
import { getMidtransTransactionStatus } from "@/server/infrastructure/midtrans/client";
import { applyOrderStatusTransition } from "@/server/application/orders";
import { notifyN8nOrderSettled } from "@/server/infrastructure/n8n/webhook";
import { enforceRateLimit, handleApiError } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    enforceRateLimit(req, "orders:sync", 30, 60_000);
    const user = await requireAuth();
    const { id } = await context.params;

    const order = await queryOne<{
      id: string;
      user_id: string;
      status: OrderStatus;
    }>(`SELECT id, user_id, status FROM orders WHERE id = $1`, [id]);

    if (!order) {
      throw new NotFoundError(`Order ${id} was not found.`);
    }

    // OWASP API1 (BOLA): Only order owner or admin may sync order status
    if (order.user_id !== user.id && user.role !== "admin") {
      throw new ForbiddenError("You do not have permission to access this order.");
    }

    if (order.status !== "Pending") {
      return NextResponse.json(
        { orderId: order.id, status: order.status, changed: false },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const settings = await getStoreSettingsRow();
    const isProduction = Boolean(settings?.midtrans_production);
    const midtransStatus = await getMidtransTransactionStatus(order.id, isProduction);

    if (!midtransStatus || midtransStatus.transactionStatus === "pending") {
      return NextResponse.json(
        { orderId: order.id, status: "Pending" as OrderStatus, changed: false },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const tx = midtransStatus.transactionStatus;
    let nextStatus: OrderStatus | null = null;
    if (tx === "settlement") {
      nextStatus = "Settled";
    } else if (tx === "capture") {
      if (midtransStatus.fraudStatus !== "challenge" && midtransStatus.fraudStatus !== "deny") {
        nextStatus = "Settled";
      }
    } else if (tx === "refund" || tx === "partial_refund") {
      nextStatus = "Refunded";
    } else if (tx === "expire" || tx === "cancel" || tx === "deny") {
      nextStatus = "Expired";
    }

    if (!nextStatus) {
      return NextResponse.json(
        { orderId: order.id, status: "Pending" as OrderStatus, changed: false },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const result = await applyOrderStatusTransition({
      orderId: order.id,
      nextStatus,
      paymentMethod: midtransStatus.paymentType || "Midtrans Snap",
      midtransTxId: midtransStatus.transactionId,
    });

    if (result.status === "Settled" && result.changed) {
      void notifyN8nOrderSettled({
        orderId: order.id,
        status: result.status,
        source: "midtrans_sync",
        paymentMethod: midtransStatus.paymentType || "Midtrans Snap",
      });
    }

    return NextResponse.json(
      { orderId: order.id, status: result.status, changed: result.changed },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return handleApiError(err, req);
  }
}
