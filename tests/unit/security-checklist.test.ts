import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BadRequestError,
  ForbiddenError,
  RateLimitError,
  UnauthorizedError,
} from "@/server/domain/errors";
import { assertCliRuntimeAllowed } from "@/server/infrastructure/ai/runner";
import {
  enforceRateLimitWithStore,
  extractClientIp,
  InMemoryRateLimitStore,
  resetRateLimitsForTests,
} from "@/server/infrastructure/http/rfc9457";

const {
  mockRequireAuth,
  mockRequireAdmin,
  mockQuery,
  mockQueryOne,
  mockWithTransaction,
  mockHashPassword,
  mockVerifyPassword,
  mockSignAccessToken,
  mockSetSessionCookies,
  mockClearSessionCookies,
  mockHashOpaqueToken,
} = vi.hoisted(() => ({
  mockRequireAuth: vi.fn(),
  mockRequireAdmin: vi.fn(),
  mockQuery: vi.fn(),
  mockQueryOne: vi.fn(),
  mockWithTransaction: vi.fn(),
  mockHashPassword: vi.fn(),
  mockVerifyPassword: vi.fn(),
  mockSignAccessToken: vi.fn(),
  mockSetSessionCookies: vi.fn(),
  mockClearSessionCookies: vi.fn(),
  mockHashOpaqueToken: vi.fn(),
}));

vi.mock("@/server/infrastructure/auth/jwt", () => ({
  requireAuth: mockRequireAuth,
  requireAdmin: mockRequireAdmin,
  computeS256Challenge: vi.fn().mockReturnValue("challenge"),
  generateCodeVerifier: vi.fn().mockReturnValue("verifier"),
  hashOpaqueToken: mockHashOpaqueToken,
  setSessionCookies: mockSetSessionCookies,
  clearSessionCookies: mockClearSessionCookies,
  signAccessToken: mockSignAccessToken,
}));

vi.mock("@/server/infrastructure/auth/password", () => ({
  hashPassword: mockHashPassword,
  verifyPassword: mockVerifyPassword,
}));

vi.mock("@/server/infrastructure/postgres/db", () => ({
  query: mockQuery,
  queryOne: mockQueryOne,
  withTransaction: mockWithTransaction,
  getPool: vi.fn(),
}));

vi.mock("@/server/infrastructure/postgres/repositories", () => ({
  getStoreSettingsRow: vi.fn().mockResolvedValue({ signed_url_minutes: 15 }),
}));

vi.mock("@/server/infrastructure/mail/mailer", () => ({
  sendOrderReceiptEmail: vi.fn(),
  sendPasswordChangedNotificationEmail: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
}));

vi.mock("@/server/infrastructure/s3/storage", () => ({
  getPrivateDownloadSignedUrl: vi.fn(),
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

import { PATCH as adminOrderPatch } from "@/app/api/admin/orders/[id]/route";
import { POST as orderSyncPost } from "@/app/api/orders/[id]/sync/route";
import { applyOrderStatusTransition } from "@/server/application/orders";
import {
  confirmPasswordReset,
  revokeRefreshToken,
  rotateRefreshSession,
} from "@/server/application/auth";

describe("Security Acceptance Checklist", () => {
  const origNodeEnv = process.env.NODE_ENV;
  const origAllowCli = process.env.AI_ALLOW_CLI_RUNTIME;
  const origTrustProxy = process.env.TRUST_PROXY;

  beforeEach(() => {
    vi.clearAllMocks();
    resetRateLimitsForTests();
    process.env.RATE_LIMIT_STORE = "memory";
    mockHashOpaqueToken.mockImplementation((v: string) => `hash:${v}`);
    mockHashPassword.mockResolvedValue("argon2$hashed");
    mockSignAccessToken.mockResolvedValue("jwt-access-token");
    mockSetSessionCookies.mockResolvedValue(undefined);
    mockClearSessionCookies.mockResolvedValue(undefined);
  });

  afterEach(() => {
    (process.env as Record<string, string | undefined>).NODE_ENV = origNodeEnv;
    process.env.AI_ALLOW_CLI_RUNTIME = origAllowCli;
    process.env.TRUST_PROXY = origTrustProxy;
  });

  it("Checklist #1 (RBAC): rejects customer and unauthenticated access to admin order endpoint", async () => {
    mockRequireAdmin.mockRejectedValueOnce(
      new ForbiddenError("Administrator privileges required.")
    );
    const req1 = new Request("http://localhost:3099/api/admin/orders/SL-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "settle" }),
    });
    const res1 = await adminOrderPatch(req1, { params: Promise.resolve({ id: "SL-1" }) });
    expect(res1.status).toBe(403);

    mockRequireAdmin.mockRejectedValueOnce(new UnauthorizedError());
    const req2 = new Request("http://localhost:3099/api/admin/orders/SL-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "settle" }),
    });
    const res2 = await adminOrderPatch(req2, { params: Promise.resolve({ id: "SL-1" }) });
    expect(res2.status).toBe(401);
  });

  it("Checklist #2 (BOLA Orders): Customer B cannot sync Customer A's order", async () => {
    mockRequireAuth.mockResolvedValueOnce({
      id: "customer-b",
      email: "b@solstave.com",
      name: "Customer B",
      role: "customer",
    });
    mockQueryOne.mockResolvedValueOnce({
      id: "SL-2026-8801",
      user_id: "customer-a",
      status: "Pending",
    });

    const req = new Request("http://localhost:3099/api/orders/SL-2026-8801/sync", {
      method: "POST",
    });
    const res = await orderSyncPost(req, {
      params: Promise.resolve({ id: "SL-2026-8801" }),
    });
    expect(res.status).toBe(403);
  });

  it("Checklist #3 (Payment Amount Integrity): rejects mismatched gross_amount before settling", async () => {
    const client = {
      query: vi.fn().mockResolvedValueOnce({
        rows: [
          {
            id: "SL-2026-8801",
            user_id: "customer-a",
            status: "Pending",
            total_idr: 65000,
            coupon_code: null,
          },
        ],
      }),
    };
    mockWithTransaction.mockImplementation(async (fn) => fn(client));

    await expect(
      applyOrderStatusTransition({
        orderId: "SL-2026-8801",
        nextStatus: "Settled",
        expectedGrossAmountIdr: 1000,
      })
    ).rejects.toThrow(BadRequestError);
    expect(client.query).toHaveBeenCalledTimes(1);
  });

  it("Checklist #6 (Password Reset): enforces single-use & expiry and revokes active refresh tokens", async () => {
    const expiredClient = {
      query: vi.fn().mockResolvedValueOnce({ rows: [] }),
    };
    mockWithTransaction.mockImplementationOnce(async (fn) => fn(expiredClient));

    await expect(
      confirmPasswordReset({ token: "expired-or-used", newPassword: "NewPassword!2026" })
    ).rejects.toThrow(BadRequestError);

    const validClient = {
      query: vi
        .fn()
        .mockResolvedValueOnce({ rows: [{ user_id: "user-1" }] })
        .mockResolvedValueOnce({ rows: [{ email: "u@solstave.com", name: "User" }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] }),
    };
    mockWithTransaction.mockImplementationOnce(async (fn) => fn(validClient));

    await confirmPasswordReset({ token: "valid-token", newPassword: "NewPassword!2026" });
    expect(validClient.query.mock.calls[2][0]).toContain("UPDATE refresh_tokens SET revoked_at = NOW()");
    expect(mockClearSessionCookies).toHaveBeenCalledTimes(1);
  });

  it("Checklist #7 (Refresh Token Rotation & Revocation): rotates once and rejects reuse", async () => {
    const activeClient = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              user_id: "user-1",
              email: "u@solstave.com",
              name: "User",
              role: "customer",
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] }),
    };
    mockWithTransaction.mockImplementationOnce(async (fn) => fn(activeClient));

    const user = await rotateRefreshSession("raw-refresh-1");
    expect(user.id).toBe("user-1");
    expect(mockSetSessionCookies).toHaveBeenCalledTimes(1);

    // Reused/revoked token returns 0 rows from atomic UPDATE ... WHERE revoked_at IS NULL
    const replayClient = {
      query: vi.fn().mockResolvedValueOnce({ rows: [] }),
    };
    mockWithTransaction.mockImplementationOnce(async (fn) => fn(replayClient));

    await expect(rotateRefreshSession("raw-refresh-1")).rejects.toThrow(UnauthorizedError);

    mockQuery.mockResolvedValueOnce([]);
    await revokeRefreshToken("raw-refresh-2");
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("UPDATE refresh_tokens SET revoked_at = NOW()"),
      ["hash:raw-refresh-2"]
    );
  });

  it("Checklist #8 (CLI Runtime Production Gate): blocks CLI runtime in production unless opted in", () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    delete process.env.AI_ALLOW_CLI_RUNTIME;
    expect(() => assertCliRuntimeAllowed()).toThrow(BadRequestError);

    process.env.AI_ALLOW_CLI_RUNTIME = "true";
    expect(() => assertCliRuntimeAllowed()).not.toThrow();
  });

  it("Checklist #11 (Rate Limiting & Trusted Proxy): ignores spoofed X-Forwarded-For unless TRUST_PROXY=true", () => {
    delete process.env.TRUST_PROXY;
    const spoofedReq = new Request("http://localhost:3099/api/ai/assistant", {
      headers: { "x-forwarded-for": "1.2.3.4" },
    });
    expect(extractClientIp(spoofedReq)).toBe("direct");

    process.env.TRUST_PROXY = "true";
    expect(extractClientIp(spoofedReq)).toBe("1.2.3.4");

    // Shared RateLimitStore enforces consistent limits across multiple instances
    const sharedStore = new InMemoryRateLimitStore();
    enforceRateLimitWithStore(sharedStore, "ai:1.2.3.4", 2, 60_000);
    enforceRateLimitWithStore(sharedStore, "ai:1.2.3.4", 2, 60_000);
    expect(() =>
      enforceRateLimitWithStore(sharedStore, "ai:1.2.3.4", 2, 60_000)
    ).toThrow(RateLimitError);
  });
});
