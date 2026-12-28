import crypto from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { verifyMidtransSignature } from "@/server/infrastructure/midtrans/client";

const { mockApplyOrderStatusTransition, mockNotifyN8nOrderSettled } = vi.hoisted(() => ({
  mockApplyOrderStatusTransition: vi.fn(),
  mockNotifyN8nOrderSettled: vi.fn(),
}));

vi.mock("@/server/application/orders", () => ({
  applyOrderStatusTransition: mockApplyOrderStatusTransition,
}));

vi.mock("@/server/infrastructure/n8n/webhook", () => ({
  notifyN8nOrderSettled: mockNotifyN8nOrderSettled,
}));

import { POST } from "@/app/api/midtrans/notification/route";

function signMidtrans(orderId: string, statusCode: string, grossAmount: string, serverKey: string) {
  return crypto
    .createHash("sha512")
    .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
    .digest("hex");
}

describe("verifyMidtransSignature", () => {
  beforeEach(() => {
    process.env.MIDTRANS_SERVER_KEY = "SB-Mid-server-test-secret";
    delete process.env.MIDTRANS_SIGNATURE_SECRET_KEY;
  });

  it("accepts a valid SHA-512 signature (case-insensitive)", () => {
    const sig = signMidtrans("SL-2026-100001", "200", "65000.00", "SB-Mid-server-test-secret");
    expect(
      verifyMidtransSignature({
        orderId: "SL-2026-100001",
        statusCode: "200",
        grossAmount: "65000.00",
        signatureKey: sig,
      })
    ).toBe(true);

    expect(
      verifyMidtransSignature({
        orderId: "SL-2026-100001",
        statusCode: "200",
        grossAmount: "65000.00",
        signatureKey: sig.toUpperCase(),
      })
    ).toBe(true);
  });

  it("rejects tampered grossAmount, orderId, or wrong-length signature without throwing", () => {
    const sig = signMidtrans("SL-2026-100001", "200", "65000.00", "SB-Mid-server-test-secret");
    expect(
      verifyMidtransSignature({
        orderId: "SL-2026-100001",
        statusCode: "200",
        grossAmount: "1000.00",
        signatureKey: sig,
      })
    ).toBe(false);

    expect(
      verifyMidtransSignature({
        orderId: "SL-2026-999999",
        statusCode: "200",
        grossAmount: "65000.00",
        signatureKey: sig,
      })
    ).toBe(false);

    expect(
      verifyMidtransSignature({
        orderId: "SL-2026-100001",
        statusCode: "200",
        grossAmount: "65000.00",
        signatureKey: "short",
      })
    ).toBe(false);
  });

  it("prefers MIDTRANS_SIGNATURE_SECRET_KEY over MIDTRANS_SERVER_KEY when set", () => {
    process.env.MIDTRANS_SIGNATURE_SECRET_KEY = "SB-Mid-signature-secret-override";
    const sigFromSignatureSecret = signMidtrans(
      "SL-2026-100001",
      "200",
      "65000.00",
      "SB-Mid-signature-secret-override"
    );
    const sigFromServerKey = signMidtrans(
      "SL-2026-100001",
      "200",
      "65000.00",
      "SB-Mid-server-test-secret"
    );

    expect(
      verifyMidtransSignature({
        orderId: "SL-2026-100001",
        statusCode: "200",
        grossAmount: "65000.00",
        signatureKey: sigFromSignatureSecret,
      })
    ).toBe(true);

    expect(
      verifyMidtransSignature({
        orderId: "SL-2026-100001",
        statusCode: "200",
        grossAmount: "65000.00",
        signatureKey: sigFromServerKey,
      })
    ).toBe(false);
  });
});

describe("POST /api/midtrans/notification", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.MIDTRANS_SERVER_KEY = "SB-Mid-server-test-secret";
    delete process.env.MIDTRANS_SIGNATURE_SECRET_KEY;
  });

  it("returns 401 RFC 9457 Problem Details on invalid signature", async () => {
    const req = new Request("http://localhost:3099/api/midtrans/notification", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        order_id: "SL-2026-100001",
        status_code: "200",
        gross_amount: "65000.00",
        signature_key: "deadbeef",
        transaction_status: "settlement",
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(mockApplyOrderStatusTransition).not.toHaveBeenCalled();
  });

  it("handles duplicate settlement idempotently without re-triggering n8n", async () => {
    const sig = signMidtrans("SL-2026-100001", "200", "65000.00", "SB-Mid-server-test-secret");
    mockApplyOrderStatusTransition.mockResolvedValueOnce({
      orderId: "SL-2026-100001",
      status: "Settled",
      changed: false,
      ignored: false,
      reason: "idempotent",
    });

    const req = new Request("http://localhost:3099/api/midtrans/notification", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        order_id: "SL-2026-100001",
        status_code: "200",
        gross_amount: "65000.00",
        signature_key: sig,
        transaction_status: "settlement",
        payment_type: "qris",
        transaction_id: "tx-1",
      }),
    });

    const res = await POST(req);
    const json = (await res.json()) as { status: string; changed: boolean };
    expect(res.status).toBe(200);
    expect(json.status).toBe("Settled");
    expect(json.changed).toBe(false);
    expect(mockNotifyN8nOrderSettled).not.toHaveBeenCalled();
  });

  it("safely ignores out-of-order expire notification after Settled", async () => {
    const sig = signMidtrans("SL-2026-100001", "200", "65000.00", "SB-Mid-server-test-secret");
    mockApplyOrderStatusTransition.mockResolvedValueOnce({
      orderId: "SL-2026-100001",
      status: "Settled",
      changed: false,
      ignored: true,
      reason: "invalid_transition",
    });

    const req = new Request("http://localhost:3099/api/midtrans/notification", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        order_id: "SL-2026-100001",
        status_code: "200",
        gross_amount: "65000.00",
        signature_key: sig,
        transaction_status: "expire",
      }),
    });

    const res = await POST(req);
    const json = (await res.json()) as { status: string; changed: boolean; ignored: boolean };
    expect(res.status).toBe(200);
    expect(json.status).toBe("Settled");
    expect(json.changed).toBe(false);
    expect(json.ignored).toBe(true);
  });

  it("acknowledges verified payment_notif_test_* notifications with 200 without touching orders", async () => {
    process.env.MIDTRANS_SIGNATURE_SECRET_KEY = "SB-Mid-signature-secret-override";
    const sig = signMidtrans(
      "payment_notif_test_123",
      "200",
      "10000.00",
      "SB-Mid-signature-secret-override"
    );

    const req = new Request("http://localhost:3099/api/midtrans/notification", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        order_id: "payment_notif_test_123",
        status_code: "200",
        gross_amount: "10000.00",
        signature_key: sig,
        transaction_status: "settlement",
      }),
    });

    const res = await POST(req);
    const json = (await res.json()) as { received: boolean; orderId: string; test: boolean };
    expect(res.status).toBe(200);
    expect(json).toEqual({
      received: true,
      orderId: "payment_notif_test_123",
      test: true,
    });
    expect(mockApplyOrderStatusTransition).not.toHaveBeenCalled();
    expect(mockNotifyN8nOrderSettled).not.toHaveBeenCalled();
  });

  it("rejects payment_notif_test_* notifications with 401 when signature is invalid", async () => {
    const req = new Request("http://localhost:3099/api/midtrans/notification", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        order_id: "payment_notif_test_123",
        status_code: "200",
        gross_amount: "10000.00",
        signature_key: "invalid-signature",
        transaction_status: "settlement",
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
    expect(mockApplyOrderStatusTransition).not.toHaveBeenCalled();
  });
});
