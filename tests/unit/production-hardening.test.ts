import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { validateCsrfOrigin } from "@/middleware";

const { mockQueryOne, mockWithTransaction, mockGetStoreSettingsRow } = vi.hoisted(() => ({
  mockQueryOne: vi.fn(),
  mockWithTransaction: vi.fn(),
  mockGetStoreSettingsRow: vi.fn(),
}));

vi.mock("@/server/infrastructure/postgres/db", () => ({
  queryOne: mockQueryOne,
  withTransaction: mockWithTransaction,
  getPool: vi.fn(),
}));

vi.mock("@/server/infrastructure/postgres/repositories", () => ({
  getStoreSettingsRow: mockGetStoreSettingsRow,
}));

vi.mock("@/server/infrastructure/midtrans/client", () => ({
  createMidtransSnapTransaction: vi.fn().mockResolvedValue({
    token: "tok",
    redirectUrl: "https://app.sandbox.midtrans.com/snap/tok",
  }),
}));

vi.mock("@/server/infrastructure/s3/storage", () => ({
  getPrivateDownloadSignedUrl: vi.fn(),
}));

vi.mock("@/server/infrastructure/mail/mailer", () => ({
  sendOrderReceiptEmail: vi.fn(),
}));

vi.mock("@/server/infrastructure/observability/logger", () => ({
  extractTraceFromRequest: vi.fn().mockReturnValue({
    traceparent: "00-11111111111111111111111111111111-1111111111111111-01",
    traceId: "11111111111111111111111111111111",
    spanId: "1111111111111111",
  }),
  getActiveTraceContext: vi.fn().mockResolvedValue({
    traceparent: "00-11111111111111111111111111111111-1111111111111111-01",
    traceId: "11111111111111111111111111111111",
    spanId: "1111111111111111",
  }),
  logWarn: vi.fn(),
  logError: vi.fn(),
}));

import { GET as healthGet } from "@/app/api/health/route";
import { createCheckoutOrder } from "@/server/application/orders";

describe("Production Hardening Checks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetStoreSettingsRow.mockResolvedValue({
      midtrans_production: false,
      signed_url_minutes: 15,
    });
  });

  it("GET /api/health returns 200 when DB is up and 503 RFC 9457 when DB fails", async () => {
    mockQueryOne.mockResolvedValueOnce({ ok: 1 });
    const okRes = await healthGet(new Request("http://localhost:3099/api/health"));
    expect(okRes.status).toBe(200);
    const okJson = (await okRes.json()) as { status: string; database: string };
    expect(okJson.status).toBe("ok");
    expect(okJson.database).toBe("up");

    mockQueryOne.mockRejectedValueOnce(new Error("ECONNREFUSED postgres://secret"));
    const errRes = await healthGet(new Request("http://localhost:3099/api/health"));
    expect(errRes.status).toBe(503);
    expect(errRes.headers.get("content-type")).toContain("application/problem+json");
    const errJson = (await errRes.json()) as { detail: string };
    expect(errJson.detail).not.toContain("ECONNREFUSED");
  });

  it("validateCsrfOrigin blocks cross-site mutating API calls and allows same-origin & webhooks", () => {
    const sameOrigin = new NextRequest("http://localhost:3099/api/checkout", {
      method: "POST",
      headers: {
        origin: "http://localhost:3099",
        "sec-fetch-site": "same-origin",
      },
    });
    expect(validateCsrfOrigin(sameOrigin)).toBe(true);

    const crossOrigin = new NextRequest("http://localhost:3099/api/checkout", {
      method: "POST",
      headers: {
        origin: "https://evil.example",
      },
    });
    expect(validateCsrfOrigin(crossOrigin)).toBe(false);

    const crossSiteFetch = new NextRequest("http://localhost:3099/api/auth/logout", {
      method: "POST",
      headers: {
        "sec-fetch-site": "cross-site",
      },
    });
    expect(validateCsrfOrigin(crossSiteFetch)).toBe(false);

    const midtransWebhook = new NextRequest(
      "http://localhost:3099/api/midtrans/notification",
      {
        method: "POST",
        headers: {
          origin: "https://api.midtrans.com",
          "sec-fetch-site": "cross-site",
        },
      }
    );
    expect(validateCsrfOrigin(midtransWebhook)).toBe(true);
  });

  it("Dockerfile enforces non-root USER nextjs and excludes coding CLIs", () => {
    const dockerfile = fs.readFileSync(
      path.resolve(process.cwd(), "Dockerfile"),
      "utf8"
    );
    expect(dockerfile).toContain("USER nextjs");
    expect(dockerfile).not.toContain("@anthropic-ai/claude-code");
    expect(dockerfile).not.toContain("@openai/codex");
  });

  it("createCheckoutOrder generates high-entropy cryptographic hex order IDs", async () => {
    const client = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              id: "paid-1",
              catalog_no: "SL-2001",
              title: "Unravel",
              price_idr: 65000,
              is_free: false,
              private_pdf_key: "scores/paid-1.pdf",
            },
          ],
        })
        .mockResolvedValue({ rows: [] }),
    };
    mockWithTransaction.mockImplementationOnce(async (fn) => fn(client));

    const res = await createCheckoutOrder({
      user: {
        id: "u1",
        email: "u@solstave.com",
        name: "User",
        role: "customer",
      },
      items: [{ scoreId: "paid-1", license: "personal" }],
    });

    expect(res.orderId).toMatch(/^SL-\d{4}-[0-9A-F]{10}$/);
  });
});
