import crypto from "node:crypto";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "@/server/domain/errors";
import { evaluateOrderTransition } from "@/server/domain/order-state-machine";
import {
  type AuthUser,
  type LicenseTier,
  type OrderStatus,
} from "@/server/domain/types";
import { getActiveTraceContext, logWarn } from "@/server/infrastructure/observability/logger";
import { queryOne, withTransaction } from "@/server/infrastructure/postgres/db";
import { getStoreSettingsRow } from "@/server/infrastructure/postgres/repositories";
import { createMidtransSnapTransaction } from "@/server/infrastructure/midtrans/client";
import { getPrivateDownloadSignedUrl } from "@/server/infrastructure/s3/storage";
import { sendOrderReceiptEmail } from "@/server/infrastructure/mail/mailer";

export interface CheckoutItemInput {
  scoreId: string;
  license: LicenseTier;
}

export async function createCheckoutOrder(params: {
  user: AuthUser;
  items: CheckoutItemInput[];
  couponCode?: string;
}) {
  if (params.items.length === 0) {
    throw new BadRequestError("Your cart is empty.");
  }

  const orderId = `SL-${new Date().getFullYear()}-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;

  const created = await withTransaction(async (client) => {
    const scoreIds = Array.from(new Set(params.items.map((i) => i.scoreId)));
    const scoreRes = await client.query<{
      id: string;
      catalog_no: string;
      title: string;
      price_idr: number;
      is_free: boolean;
      private_pdf_key: string;
    }>(
      `SELECT id, catalog_no, title, price_idr, is_free, private_pdf_key FROM scores WHERE id = ANY($1::text[])`,
      [scoreIds]
    );

    const scoreMap = new Map(scoreRes.rows.map((s) => [s.id, s]));
    const resolvedItems: Array<{
      scoreId: string;
      catalogNo: string;
      title: string;
      license: LicenseTier;
      priceIdr: number;
      privatePdfKey: string;
    }> = [];

    let subtotal = 0;
    for (const reqItem of params.items) {
      const score = scoreMap.get(reqItem.scoreId);
      if (!score) {
        throw new NotFoundError(`Score ${reqItem.scoreId} was not found.`);
      }
      const itemPrice = score.is_free ? 0 : score.price_idr;
      subtotal += itemPrice;
      resolvedItems.push({
        scoreId: score.id,
        catalogNo: score.catalog_no,
        title: score.title,
        license: "personal",
        priceIdr: itemPrice,
        privatePdfKey: score.private_pdf_key,
      });
    }

    let discountIdr = 0;
    let appliedCoupon: string | null = null;
    if (params.couponCode?.trim() && subtotal > 0) {
      const code = params.couponCode.trim().toUpperCase();
      const couponRes = await client.query<{
        code: string;
        discount_percent: number;
        active: boolean;
      }>(`SELECT code, discount_percent, active FROM coupons WHERE code = $1`, [code]);
      const coupon = couponRes.rows[0];
      if (!coupon || !coupon.active) {
        throw new BadRequestError(`Discount code "${code}" is invalid or inactive.`);
      }
      discountIdr = Math.round((subtotal * coupon.discount_percent) / 100);
      appliedCoupon = coupon.code;
    }

    const totalIdr = Math.max(0, subtotal - discountIdr);
    const settings = await getStoreSettingsRow(client);
    const isProduction = Boolean(settings?.midtrans_production);

    if (totalIdr === 0) {
      await client.query(
        `INSERT INTO orders (id, user_id, total_idr, discount_idr, coupon_code, status, payment_method, settled_at)
         VALUES ($1, $2, 0, $3, $4, 'Settled', 'Free', NOW())`,
        [orderId, params.user.id, discountIdr, appliedCoupon]
      );
      for (const item of resolvedItems) {
        await client.query(
          `INSERT INTO order_items (order_id, score_id, title, catalog_no, license_tier, price_idr)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [orderId, item.scoreId, item.title, item.catalogNo, item.license, item.priceIdr]
        );
        await client.query(
          `INSERT INTO entitlements (user_id, score_id, order_id)
           VALUES ($1, $2, $3)
           ON CONFLICT (user_id, score_id) DO UPDATE SET revoked_at = NULL, order_id = EXCLUDED.order_id, granted_at = NOW()`,
          [params.user.id, item.scoreId, orderId]
        );
      }
      return {
        orderId,
        status: "Settled" as OrderStatus,
        totalIdr: 0,
        snapToken: null,
        redirectUrl: null,
        resolvedItems,
        signedUrlMinutes: settings?.signed_url_minutes ?? 15,
      };
    }

    const snap = await createMidtransSnapTransaction({
      orderId,
      grossAmount: totalIdr,
      customerName: params.user.name,
      customerEmail: params.user.email,
      items: resolvedItems.map((i) => ({
        id: i.scoreId,
        name: i.title,
        price: i.priceIdr,
        quantity: 1,
      })),
      isProduction,
    });

    await client.query(
      `INSERT INTO orders (
         id, user_id, total_idr, discount_idr, coupon_code, status,
         payment_method, midtrans_snap_token, midtrans_redirect_url
       ) VALUES ($1, $2, $3, $4, $5, 'Pending', 'Midtrans Snap', $6, $7)`,
      [
        orderId,
        params.user.id,
        totalIdr,
        discountIdr,
        appliedCoupon,
        snap.token,
        snap.redirectUrl,
      ]
    );

    for (const item of resolvedItems) {
      await client.query(
        `INSERT INTO order_items (order_id, score_id, title, catalog_no, license_tier, price_idr)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [orderId, item.scoreId, item.title, item.catalogNo, item.license, item.priceIdr]
      );
    }

    return {
      orderId,
      status: "Pending" as OrderStatus,
      totalIdr,
      snapToken: snap.token,
      redirectUrl: snap.redirectUrl,
      resolvedItems,
      signedUrlMinutes: settings?.signed_url_minutes ?? 15,
    };
  });

  if (created.status === "Settled") {
    await sendReceiptForOrder(created.orderId).catch((err) => {
      console.error("[Mailpit] Failed to send free-order receipt:", err);
    });
  }

  return {
    orderId: created.orderId,
    status: created.status,
    totalIdr: created.totalIdr,
    snapToken: created.snapToken,
    redirectUrl: created.redirectUrl,
  };
}

export interface OrderTransitionResult {
  orderId: string;
  status: OrderStatus;
  changed: boolean;
  ignored: boolean;
  reason: "valid_transition" | "idempotent" | "invalid_transition";
}

export async function applyOrderStatusTransition(params: {
  orderId: string;
  nextStatus: OrderStatus;
  paymentMethod?: string;
  midtransTxId?: string;
  expectedGrossAmountIdr?: number;
  rejectInvalidTransition?: boolean;
}): Promise<OrderTransitionResult> {
  const result = await withTransaction(async (client) => {
    const orderRes = await client.query<{
      id: string;
      user_id: string;
      status: OrderStatus;
      total_idr: number;
      coupon_code: string | null;
    }>(`SELECT id, user_id, status, total_idr, coupon_code FROM orders WHERE id = $1 FOR UPDATE`, [
      params.orderId,
    ]);

    const order = orderRes.rows[0];
    if (!order) {
      throw new NotFoundError(`Order ${params.orderId} not found.`);
    }

    if (
      params.expectedGrossAmountIdr !== undefined &&
      Math.round(params.expectedGrossAmountIdr) !== order.total_idr
    ) {
      throw new BadRequestError(
        "Payment gross amount does not match order total.",
        "amount_mismatch"
      );
    }

    const evaluation = evaluateOrderTransition(order.status, params.nextStatus);
    if (!evaluation.allowed) {
      if (params.rejectInvalidTransition) {
        throw new ConflictError(evaluation.detail, "invalid_order_transition");
      }
      return {
        orderId: order.id,
        status: order.status,
        changed: false,
        ignored: true,
        reason: evaluation.reason,
        detail: evaluation.detail,
      };
    }

    if (!evaluation.changed) {
      return {
        orderId: order.id,
        status: order.status,
        changed: false,
        ignored: false,
        reason: evaluation.reason,
      };
    }

    if (params.nextStatus === "Settled") {
      await client.query(
        `UPDATE orders
         SET status = 'Settled',
             payment_method = COALESCE($2, payment_method),
             midtrans_tx_id = COALESCE($3, midtrans_tx_id),
             settled_at = COALESCE(settled_at, NOW())
         WHERE id = $1`,
        [order.id, params.paymentMethod ?? null, params.midtransTxId ?? null]
      );

      const itemsRes = await client.query<{ score_id: string }>(
        `SELECT score_id FROM order_items WHERE order_id = $1`,
        [order.id]
      );
      for (const item of itemsRes.rows) {
        await client.query(
          `INSERT INTO entitlements (user_id, score_id, order_id)
           VALUES ($1, $2, $3)
           ON CONFLICT (user_id, score_id) DO UPDATE SET revoked_at = NULL, order_id = EXCLUDED.order_id, granted_at = NOW()`,
          [order.user_id, item.score_id, order.id]
        );
      }

      if (order.coupon_code && order.status === "Pending") {
        await client.query(`UPDATE coupons SET usage_count = usage_count + 1 WHERE code = $1`, [
          order.coupon_code,
        ]);
      }
    } else if (params.nextStatus === "Refunded") {
      await client.query(`UPDATE orders SET status = 'Refunded' WHERE id = $1`, [order.id]);
      await client.query(
        `UPDATE entitlements SET revoked_at = NOW() WHERE order_id = $1`,
        [order.id]
      );
    } else {
      await client.query(`UPDATE orders SET status = $2 WHERE id = $1`, [
        order.id,
        params.nextStatus,
      ]);
    }

    return {
      orderId: order.id,
      status: params.nextStatus,
      changed: true,
      ignored: false,
      reason: evaluation.reason,
    };
  });

  if (result.ignored) {
    const trace = await getActiveTraceContext();
    logWarn({
      trace,
      category: "SECURITY_AUDIT",
      action: "order.transition.ignored_out_of_order",
      message: `Ignored out-of-order transition for ${result.orderId}: ${result.detail}`,
    });
  }

  if (result.changed && result.status === "Settled") {
    await sendReceiptForOrder(result.orderId);
  }

  return {
    orderId: result.orderId,
    status: result.status,
    changed: result.changed,
    ignored: result.ignored,
    reason: result.reason,
  };
}

export async function sendReceiptForOrder(orderId: string): Promise<void> {
  const order = await queryOne<{
    id: string;
    total_idr: number;
    customer_name: string;
    customer_email: string;
  }>(
    `SELECT o.id, o.total_idr, u.name AS customer_name, u.email AS customer_email
     FROM orders o JOIN users u ON u.id = o.user_id WHERE o.id = $1`,
    [orderId]
  );
  if (!order) throw new NotFoundError(`Order ${orderId} not found.`);

  const settings = await getStoreSettingsRow();
  const expiresSeconds = (settings?.signed_url_minutes ?? 15) * 60;

  const { rows: itemRows } = await (
    await import("@/server/infrastructure/postgres/db")
  )
    .getPool()
    .query<{ title: string; catalog_no: string; private_pdf_key: string }>(
      `SELECT oi.title, oi.catalog_no, s.private_pdf_key
       FROM order_items oi JOIN scores s ON s.id = oi.score_id
       WHERE oi.order_id = $1`,
      [orderId]
    );

  const items = await Promise.all(
    itemRows.map(async (item) => ({
      title: item.title,
      catalogNo: item.catalog_no,
      downloadUrl: await getPrivateDownloadSignedUrl(
        item.private_pdf_key,
        `${item.catalog_no}.pdf`,
        expiresSeconds
      ),
    }))
  );

  await sendOrderReceiptEmail({
    to: order.customer_email,
    customerName: order.customer_name,
    orderId: order.id,
    totalIdr: order.total_idr,
    items,
  });
}
