import { logWarn } from "@/server/infrastructure/observability/logger";

export interface OrderSettledWebhookPayload {
  orderId: string;
  status: string;
  source: "midtrans_notification" | "midtrans_sync";
  paymentMethod?: string;
}

/**
 * Dispatches an order-settled automation event to n8n when N8N_WEBHOOK_URL is configured.
 * Non-blocking and fail-safe so payment settlement never fails if n8n is unreachable.
 */
export async function notifyN8nOrderSettled(
  payload: OrderSettledWebhookPayload
): Promise<void> {
  const url = process.env.N8N_WEBHOOK_URL?.trim();
  if (!url) return;

  const secret = process.env.N8N_WEBHOOK_SECRET?.trim() ?? "";

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(secret ? { "X-Solstave-Webhook-Secret": secret } : {}),
      },
      body: JSON.stringify({
        event: "order.settled",
        timestamp: new Date().toISOString(),
        ...payload,
      }),
      signal: AbortSignal.timeout(5_000),
    });

    if (!res.ok) {
      logWarn({
        category: "APPLICATION_FAULT",
        action: "n8n.webhook.non_2xx",
        message: `n8n webhook returned HTTP ${res.status} for order ${payload.orderId}`,
      });
    }
  } catch (err) {
    logWarn({
      category: "APPLICATION_FAULT",
      action: "n8n.webhook.failed",
      message: err instanceof Error ? err.message : "Failed to reach n8n webhook",
    });
  }
}
