import type { OrderStatus } from "@/server/domain/types";

/**
 * Finite state machine of valid order status transitions.
 * `Expired` and `Refunded` are terminal states.
 */
export const ALLOWED_ORDER_TRANSITIONS: Readonly<
  Record<OrderStatus, readonly OrderStatus[]>
> = {
  Pending: ["Settled", "Expired"],
  Settled: ["Refunded"],
  Expired: [],
  Refunded: [],
};

export type OrderTransitionEvaluation =
  | { allowed: true; changed: false; reason: "idempotent" }
  | { allowed: true; changed: true; reason: "valid_transition" }
  | { allowed: false; changed: false; reason: "invalid_transition"; detail: string };

/**
 * Evaluates whether transitioning an order from `current` to `next` is valid,
 * idempotent (no-op), or illegal (e.g. Settled -> Pending or Settled -> Expired).
 */
export function evaluateOrderTransition(
  current: OrderStatus,
  next: OrderStatus
): OrderTransitionEvaluation {
  if (current === next) {
    return { allowed: true, changed: false, reason: "idempotent" };
  }

  const allowedTargets = ALLOWED_ORDER_TRANSITIONS[current] ?? [];
  if (allowedTargets.includes(next)) {
    return { allowed: true, changed: true, reason: "valid_transition" };
  }

  return {
    allowed: false,
    changed: false,
    reason: "invalid_transition",
    detail: `Illegal order status transition from "${current}" to "${next}".`,
  };
}

/**
 * Maps Midtrans `transaction_status` + `fraud_status` into a Solstave `OrderStatus`.
 * Returns `null` for unrecognized statuses.
 */
export function mapMidtransStatusToOrderStatus(
  transactionStatus: string,
  fraudStatus?: string
): OrderStatus | null {
  const tx = transactionStatus.trim().toLowerCase();
  const fraud = fraudStatus?.trim().toLowerCase();

  if (tx === "settlement") {
    return "Settled";
  }
  if (tx === "capture") {
    if (fraud === "deny") return "Expired";
    if (fraud === "challenge") return "Pending";
    return "Settled";
  }
  if (tx === "pending") {
    return "Pending";
  }
  if (tx === "expire" || tx === "cancel" || tx === "deny") {
    return "Expired";
  }
  if (tx === "refund" || tx === "partial_refund") {
    return "Refunded";
  }
  return null;
}
