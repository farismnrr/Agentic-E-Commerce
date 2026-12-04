import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  UnauthorizedError,
} from "@/server/domain/errors";

const {
  mockQueryOne,
  mockWithTransaction,
  mockHashPassword,
  mockVerifyPassword,
  mockSignAccessToken,
  mockSetSessionCookies,
  mockClearSessionCookies,
  mockHashOpaqueToken,
  mockSendPasswordResetEmail,
  mockSendPasswordChangedNotificationEmail,
  mockGetStoreSettingsRow,
  mockCreateMidtransSnapTransaction,
  mockGetPrivateDownloadSignedUrl,
  mockSendOrderReceiptEmail,
  mockGetPool,
} = vi.hoisted(() => ({
  mockQueryOne: vi.fn(),
  mockWithTransaction: vi.fn(),
  mockHashPassword: vi.fn(),
  mockVerifyPassword: vi.fn(),
  mockSignAccessToken: vi.fn(),
  mockSetSessionCookies: vi.fn(),
  mockClearSessionCookies: vi.fn(),
  mockHashOpaqueToken: vi.fn(),
  mockSendPasswordResetEmail: vi.fn(),
  mockSendPasswordChangedNotificationEmail: vi.fn(),
  mockGetStoreSettingsRow: vi.fn(),
  mockCreateMidtransSnapTransaction: vi.fn(),
  mockGetPrivateDownloadSignedUrl: vi.fn(),
  mockSendOrderReceiptEmail: vi.fn(),
  mockGetPool: vi.fn(),
}));

vi.mock("@/server/infrastructure/postgres/db", () => ({
  query: vi.fn(),
  queryOne: mockQueryOne,
  withTransaction: mockWithTransaction,
  getPool: mockGetPool,
}));

vi.mock("@/server/infrastructure/auth/password", () => ({
  hashPassword: mockHashPassword,
  verifyPassword: mockVerifyPassword,
}));

vi.mock("@/server/infrastructure/auth/jwt", () => ({
  computeS256Challenge: vi.fn().mockReturnValue("challenge"),
  generateCodeVerifier: vi.fn().mockReturnValue("verifier"),
  hashOpaqueToken: mockHashOpaqueToken,
  setSessionCookies: mockSetSessionCookies,
  clearSessionCookies: mockClearSessionCookies,
  signAccessToken: mockSignAccessToken,
}));

vi.mock("@/server/infrastructure/mail/mailer", () => ({
  sendPasswordResetEmail: mockSendPasswordResetEmail,
  sendPasswordChangedNotificationEmail: mockSendPasswordChangedNotificationEmail,
  sendOrderReceiptEmail: mockSendOrderReceiptEmail,
}));

vi.mock("@/server/infrastructure/postgres/repositories", () => ({
  getStoreSettingsRow: mockGetStoreSettingsRow,
}));

vi.mock("@/server/infrastructure/midtrans/client", () => ({
  createMidtransSnapTransaction: mockCreateMidtransSnapTransaction,
}));

vi.mock("@/server/infrastructure/s3/storage", () => ({
  getPrivateDownloadSignedUrl: mockGetPrivateDownloadSignedUrl,
}));

vi.mock("@/server/infrastructure/observability/logger", () => ({
  getActiveTraceContext: vi.fn().mockResolvedValue({
    traceparent: "00-11111111111111111111111111111111-1111111111111111-01",
    traceId: "11111111111111111111111111111111",
    spanId: "1111111111111111",
  }),
  logWarn: vi.fn(),
}));

import {
  changePassword,
  loginWithPassword,
  registerCustomer,
  requestPasswordReset,
} from "@/server/application/auth";
import { createCheckoutOrder } from "@/server/application/orders";

describe("Auth Use Cases (application/auth.ts)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SERVER_URL = "http://localhost:3099";
    mockHashOpaqueToken.mockImplementation((v: string) => `hash:${v}`);
    mockHashPassword.mockResolvedValue("hashed-pw");
    mockSignAccessToken.mockResolvedValue("access-jwt");
    mockSetSessionCookies.mockResolvedValue(undefined);
  });

  it("registerCustomer rejects duplicate emails and issues PKCE session for new users", async () => {
    mockQueryOne.mockResolvedValueOnce({ id: "existing" });
    await expect(
      registerCustomer({ name: "A", email: "a@solstave.com", password: "Password!123" })
    ).rejects.toThrow(ConflictError);

    mockQueryOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: "user-1",
        email: "a@solstave.com",
        name: "A",
        role: "customer",
      });

    const pkceClient = {
      query: vi
        .fn()
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ user_id: "user-1" }] })
        .mockResolvedValueOnce({ rows: [] }),
    };
    mockWithTransaction.mockImplementationOnce(async (fn) => fn(pkceClient));

    const user = await registerCustomer({
      name: "A",
      email: "A@Solstave.com",
      password: "Password!123",
    });
    expect(user.id).toBe("user-1");
    expect(mockSetSessionCookies).toHaveBeenCalledTimes(1);
  });

  it("loginWithPassword validates credentials and issues PKCE session", async () => {
    mockQueryOne.mockResolvedValueOnce(null);
    await expect(
      loginWithPassword({ email: "x@solstave.com", password: "bad" })
    ).rejects.toThrow(UnauthorizedError);

    mockQueryOne.mockResolvedValueOnce({
      id: "user-1",
      email: "x@solstave.com",
      name: "X",
      password_hash: "h",
      role: "customer",
    });
    mockVerifyPassword.mockResolvedValueOnce(false);
    await expect(
      loginWithPassword({ email: "x@solstave.com", password: "wrong" })
    ).rejects.toThrow(UnauthorizedError);

    mockQueryOne.mockResolvedValueOnce({
      id: "user-1",
      email: "x@solstave.com",
      name: "X",
      password_hash: "h",
      role: "customer",
    });
    mockVerifyPassword.mockResolvedValueOnce(true);
    const pkceClient = {
      query: vi
        .fn()
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ user_id: "user-1" }] })
        .mockResolvedValueOnce({ rows: [] }),
    };
    mockWithTransaction.mockImplementationOnce(async (fn) => fn(pkceClient));

    const loggedIn = await loginWithPassword({
      email: "x@solstave.com",
      password: "correct",
    });
    expect(loggedIn.email).toBe("x@solstave.com");
  });

  it("changePassword verifies current password, revokes tokens, and re-issues session", async () => {
    mockQueryOne.mockResolvedValueOnce({
      id: "u1",
      email: "u@solstave.com",
      name: "U",
      role: "customer",
      password_hash: "h",
    });
    mockVerifyPassword.mockResolvedValueOnce(false);
    await expect(
      changePassword({
        userId: "u1",
        currentPassword: "wrong",
        newPassword: "NewPassword!2026",
      })
    ).rejects.toThrow(UnauthorizedError);

    mockQueryOne.mockResolvedValueOnce({
      id: "u1",
      email: "u@solstave.com",
      name: "U",
      role: "customer",
      password_hash: "h",
    });
    mockVerifyPassword.mockResolvedValueOnce(true);
    await expect(
      changePassword({
        userId: "u1",
        currentPassword: "SamePassword!2026",
        newPassword: "SamePassword!2026",
      })
    ).rejects.toThrow(BadRequestError);

    mockQueryOne.mockResolvedValueOnce({
      id: "u1",
      email: "u@solstave.com",
      name: "U",
      role: "customer",
      password_hash: "h",
    });
    mockVerifyPassword.mockResolvedValueOnce(true);
    const updateClient = {
      query: vi.fn().mockResolvedValue({ rows: [] }),
    };
    const pkceClient = {
      query: vi
        .fn()
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ user_id: "u1" }] })
        .mockResolvedValueOnce({ rows: [] }),
    };
    mockWithTransaction
      .mockImplementationOnce(async (fn) => fn(updateClient))
      .mockImplementationOnce(async (fn) => fn(pkceClient));

    await changePassword({
      userId: "u1",
      currentPassword: "OldPassword!2026",
      newPassword: "NewPassword!2026",
    });
    expect(mockSendPasswordChangedNotificationEmail).toHaveBeenCalledTimes(1);
  });

  it("requestPasswordReset prevents enumeration and emails known users", async () => {
    mockQueryOne.mockResolvedValueOnce(null);
    await requestPasswordReset("unknown@solstave.com");
    expect(mockSendPasswordResetEmail).not.toHaveBeenCalled();

    mockQueryOne.mockResolvedValueOnce({
      id: "u1",
      email: "u@solstave.com",
      name: "User",
    });
    const client = { query: vi.fn().mockResolvedValue({ rows: [] }) };
    mockWithTransaction.mockImplementationOnce(async (fn) => fn(client));

    await requestPasswordReset("u@solstave.com");
    expect(mockSendPasswordResetEmail).toHaveBeenCalledTimes(1);
  });
});

describe("Checkout Use Case (createCheckoutOrder)", () => {
  const user = {
    id: "user-1",
    email: "cust@solstave.com",
    name: "Customer",
    role: "customer" as const,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetStoreSettingsRow.mockResolvedValue({
      midtrans_production: false,
      signed_url_minutes: 15,
    });
  });

  it("rejects empty carts and missing scores", async () => {
    await expect(createCheckoutOrder({ user, items: [] })).rejects.toThrow(
      BadRequestError
    );

    const client = {
      query: vi.fn().mockResolvedValueOnce({ rows: [] }),
    };
    mockWithTransaction.mockImplementationOnce(async (fn) => fn(client));
    await expect(
      createCheckoutOrder({
        user,
        items: [{ scoreId: "missing", license: "personal" }],
      })
    ).rejects.toThrow(NotFoundError);
  });

  it("settles free orders immediately and grants entitlement", async () => {
    const client = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              id: "free-1",
              catalog_no: "SL-1001",
              title: "Free Score",
              price_idr: 0,
              is_free: true,
              private_pdf_key: "scores/free-1.pdf",
            },
          ],
        })
        .mockResolvedValue({ rows: [] }),
    };
    mockWithTransaction.mockImplementationOnce(async (fn) => fn(client));
    mockQueryOne.mockResolvedValueOnce({
      id: "SL-2026-111111",
      total_idr: 0,
      customer_name: "Customer",
      customer_email: "cust@solstave.com",
    });
    mockGetPool.mockReturnValueOnce({
      query: vi.fn().mockResolvedValueOnce({
        rows: [
          {
            title: "Free Score",
            catalog_no: "SL-1001",
            private_pdf_key: "scores/free-1.pdf",
          },
        ],
      }),
    });
    mockGetPrivateDownloadSignedUrl.mockResolvedValueOnce("https://minio.local/free.pdf");
    mockSendOrderReceiptEmail.mockResolvedValueOnce(undefined);

    const result = await createCheckoutOrder({
      user,
      items: [{ scoreId: "free-1", license: "personal" }],
    });
    expect(result.status).toBe("Settled");
    expect(result.totalIdr).toBe(0);
    expect(mockCreateMidtransSnapTransaction).not.toHaveBeenCalled();
  });

  it("applies valid coupon discount and creates Midtrans Snap Pending order", async () => {
    const client = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              id: "paid-1",
              catalog_no: "SL-2001",
              title: "Unravel",
              price_idr: 100000,
              is_free: false,
              private_pdf_key: "scores/paid-1.pdf",
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [{ code: "WELCOME15", discount_percent: 15, active: true }],
        })
        .mockResolvedValue({ rows: [] }),
    };
    mockWithTransaction.mockImplementationOnce(async (fn) => fn(client));
    mockCreateMidtransSnapTransaction.mockResolvedValueOnce({
      token: "snap-token-123",
      redirectUrl: "https://app.sandbox.midtrans.com/snap/123",
    });

    const result = await createCheckoutOrder({
      user,
      items: [{ scoreId: "paid-1", license: "personal" }],
      couponCode: "welcome15",
    });

    expect(result.status).toBe("Pending");
    expect(result.totalIdr).toBe(85000);
    expect(result.snapToken).toBe("snap-token-123");
    expect(mockCreateMidtransSnapTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ grossAmount: 85000 })
    );
  });
});
