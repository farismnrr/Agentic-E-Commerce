import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConflictError, NotFoundError } from "@/server/domain/errors";
import {
  ALLOWED_ORDER_TRANSITIONS,
  evaluateOrderTransition,
  mapMidtransStatusToOrderStatus,
} from "@/server/domain/order-state-machine";
import type { OrderStatus } from "@/server/domain/types";

const {
  mockWithTransaction,
  mockSendOrderReceiptEmail,
  mockGetStoreSettingsRow,
  mockGetPrivateDownloadSignedUrl,
  mockGetPool,
  mockQueryOne,
} = vi.hoisted(() => ({
  mockWithTransaction: vi.fn(),
  mockSendOrderReceiptEmail: vi.fn(),
  mockGetStoreSettingsRow: vi.fn(),
  mockGetPrivateDownloadSignedUrl: vi.fn(),
  mockGetPool: vi.fn(),
  mockQueryOne: vi.fn(),
}));

vi.mock("@/server/infrastructure/postgres/db", () => ({
  withTransaction: mockWithTransaction,
  queryOne: mockQueryOne,
  getPool: mockGetPool,
}));

vi.mock("@/server/infrastructure/postgres/repositories", () => ({
  getStoreSettingsRow: mockGetStoreSettingsRow,
}));

vi.mock("@/server/infrastructure/s3/storage", () => ({
  getPrivateDownloadSignedUrl: mockGetPrivateDownloadSignedUrl,
}));

vi.mock("@/server/infrastructure/mail/mailer", () => ({
  sendOrderReceiptEmail: mockSendOrderReceiptEmail,
}));

vi.mock("@/server/infrastructure/observability/logger", () => ({
  getActiveTraceContext: vi.fn().mockResolvedValue({
    traceparent: "00-11111111111111111111111111111111-1111111111111111-01",
    traceId: "11111111111111111111111111111111",
    spanId: "1111111111111111",
  }),
  logWarn: vi.fn(),
}));

import { applyOrderStatusTransition } from "@/server/application/orders";

describe("evaluateOrderTransition (Finite State Machine)", () => {
  const allStatuses: OrderStatus[] = ["Pending", "Settled", "Refunded", "Expired"];

  it("treats all self-transitions as idempotent no-ops", () => {
    for (const status of allStatuses) {
      const res = evaluateOrderTransition(status, status);
      expect(res).toEqual({ allowed: true, changed: false, reason: "idempotent" });
    }
  });

  it("allows only documented forward transitions", () => {
    for (const current of allStatuses) {
      for (const next of allStatuses) {
        if (current === next) continue;
        const res = evaluateOrderTransition(current, next);
        const expectedAllowed = ALLOWED_ORDER_TRANSITIONS[current].includes(next);
        expect(res.allowed).toBe(expectedAllowed);
        expect(res.changed).toBe(expectedAllowed);
      }
    }
  });

  it("blocks Settled -> Pending and Settled -> Expired", () => {
    expect(evaluateOrderTransition("Settled", "Pending").allowed).toBe(false);
    expect(evaluateOrderTransition("Settled", "Expired").allowed).toBe(false);
  });

  it("treats Expired and Refunded as terminal states", () => {
    expect(evaluateOrderTransition("Expired", "Settled").allowed).toBe(false);
    expect(evaluateOrderTransition("Refunded", "Settled").allowed).toBe(false);
    expect(evaluateOrderTransition("Refunded", "Pending").allowed).toBe(false);
  });
});

describe("mapMidtransStatusToOrderStatus", () => {
  it("maps Midtrans statuses accurately", () => {
    expect(mapMidtransStatusToOrderStatus("settlement")).toBe("Settled");
    expect(mapMidtransStatusToOrderStatus("capture", "accept")).toBe("Settled");
    expect(mapMidtransStatusToOrderStatus("capture", "deny")).toBe("Expired");
    expect(mapMidtransStatusToOrderStatus("capture", "challenge")).toBe("Pending");
    expect(mapMidtransStatusToOrderStatus("pending")).toBe("Pending");
    expect(mapMidtransStatusToOrderStatus("expire")).toBe("Expired");
    expect(mapMidtransStatusToOrderStatus("cancel")).toBe("Expired");
    expect(mapMidtransStatusToOrderStatus("deny")).toBe("Expired");
    expect(mapMidtransStatusToOrderStatus("refund")).toBe("Refunded");
    expect(mapMidtransStatusToOrderStatus("partial_refund")).toBe("Refunded");
    expect(mapMidtransStatusToOrderStatus("unknown_status")).toBeNull();
  });
});

describe("applyOrderStatusTransition (Concurrency & Idempotency)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockQueryOne.mockResolvedValue({
      id: "SL-2026-100001",
      total_idr: 65000,
      customer_name: "Test User",
      customer_email: "test@solstave.com",
    });
    mockGetStoreSettingsRow.mockResolvedValue({ signed_url_minutes: 15 });
    mockGetPool.mockReturnValue({
      query: vi.fn().mockResolvedValue({
        rows: [
          {
            title: "Unravel",
            catalog_no: "SL-2001",
            private_pdf_key: "scores/unravel.pdf",
          },
        ],
      }),
    });
    mockGetPrivateDownloadSignedUrl.mockResolvedValue("https://minio.local/signed.pdf");
    mockSendOrderReceiptEmail.mockResolvedValue(undefined);
  });

  it("throws NotFoundError when order does not exist", async () => {
    const client = {
      query: vi.fn().mockResolvedValueOnce({ rows: [] }),
    };
    mockWithTransaction.mockImplementation(async (fn) => fn(client));

    await expect(
      applyOrderStatusTransition({ orderId: "SL-MISSING", nextStatus: "Settled" })
    ).rejects.toThrow(NotFoundError);
  });

  it("is idempotent on duplicate Settled webhook (no double coupon increment or receipt)", async () => {
    const client = {
      query: vi.fn().mockResolvedValueOnce({
        rows: [
          {
            id: "SL-2026-100001",
            user_id: "user-1",
            status: "Settled",
            total_idr: 65000,
            coupon_code: "WELCOME15",
          },
        ],
      }),
    };
    mockWithTransaction.mockImplementation(async (fn) => fn(client));

    const result = await applyOrderStatusTransition({
      orderId: "SL-2026-100001",
      nextStatus: "Settled",
      paymentMethod: "qris",
      midtransTxId: "tx-1",
    });

    expect(result).toEqual({
      orderId: "SL-2026-100001",
      status: "Settled",
      changed: false,
      ignored: false,
      reason: "idempotent",
    });
    expect(client.query).toHaveBeenCalledTimes(1); // Only SELECT ... FOR UPDATE
    expect(mockSendOrderReceiptEmail).not.toHaveBeenCalled();
  });

  it("ignores out-of-order Pending or Expired webhook after Settled without mutating DB", async () => {
    for (const staleStatus of ["Pending", "Expired"] as const) {
      const client = {
        query: vi.fn().mockResolvedValueOnce({
          rows: [
            {
              id: "SL-2026-100001",
              user_id: "user-1",
              status: "Settled",
              total_idr: 65000,
              coupon_code: null,
            },
          ],
        }),
      };
      mockWithTransaction.mockImplementation(async (fn) => fn(client));

      const result = await applyOrderStatusTransition({
        orderId: "SL-2026-100001",
        nextStatus: staleStatus,
      });

      expect(result).toEqual({
        orderId: "SL-2026-100001",
        status: "Settled",
        changed: false,
        ignored: true,
        reason: "invalid_transition",
      });
      expect(client.query).toHaveBeenCalledTimes(1);
    }
  });

  it("throws ConflictError (409) when rejectInvalidTransition=true (admin mode)", async () => {
    const client = {
      query: vi.fn().mockResolvedValueOnce({
        rows: [
          {
            id: "SL-2026-100001",
            user_id: "user-1",
            status: "Settled",
            total_idr: 65000,
            coupon_code: null,
          },
        ],
      }),
    };
    mockWithTransaction.mockImplementation(async (fn) => fn(client));

    await expect(
      applyOrderStatusTransition({
        orderId: "SL-2026-100001",
        nextStatus: "Expired",
        rejectInvalidTransition: true,
      })
    ).rejects.toThrow(ConflictError);
  });

  it("grants entitlements and increments coupon once on Pending -> Settled", async () => {
    const client = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              id: "SL-2026-100001",
              user_id: "user-1",
              status: "Pending",
              total_idr: 65000,
              coupon_code: "WELCOME15",
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] }) // UPDATE orders
        .mockResolvedValueOnce({ rows: [{ score_id: "score-1" }] }) // SELECT order_items
        .mockResolvedValueOnce({ rows: [] }) // INSERT entitlements
        .mockResolvedValueOnce({ rows: [] }), // UPDATE coupons
    };
    mockWithTransaction.mockImplementation(async (fn) => fn(client));

    const result = await applyOrderStatusTransition({
      orderId: "SL-2026-100001",
      nextStatus: "Settled",
      paymentMethod: "qris",
      midtransTxId: "tx-99",
    });

    expect(result).toEqual({
      orderId: "SL-2026-100001",
      status: "Settled",
      changed: true,
      ignored: false,
      reason: "valid_transition",
    });
    expect(client.query).toHaveBeenCalledTimes(5);
    expect(mockSendOrderReceiptEmail).toHaveBeenCalledTimes(1);
  });

  it("revokes entitlements on Settled -> Refunded", async () => {
    const client = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              id: "SL-2026-100001",
              user_id: "user-1",
              status: "Settled",
              total_idr: 65000,
              coupon_code: null,
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] }) // UPDATE orders
        .mockResolvedValueOnce({ rows: [] }), // UPDATE entitlements revoked_at
    };
    mockWithTransaction.mockImplementation(async (fn) => fn(client));

    const result = await applyOrderStatusTransition({
      orderId: "SL-2026-100001",
      nextStatus: "Refunded",
    });

    expect(result.status).toBe("Refunded");
    expect(result.changed).toBe(true);
    expect(client.query.mock.calls[2][0]).toContain("UPDATE entitlements SET revoked_at = NOW()");
  });
});
