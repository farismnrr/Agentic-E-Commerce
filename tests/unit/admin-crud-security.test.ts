import { beforeEach, describe, expect, it, vi } from "vitest";
import { ForbiddenError } from "@/server/domain/errors";

const { mockRequireAdmin } = vi.hoisted(() => ({
  mockRequireAdmin: vi.fn(),
}));

vi.mock("@/server/infrastructure/auth/jwt", () => ({
  requireAdmin: mockRequireAdmin,
}));

vi.mock("@/server/infrastructure/postgres/db", () => ({
  query: vi.fn(),
  queryOne: vi.fn(),
  withTransaction: vi.fn(),
}));

vi.mock("@/server/infrastructure/postgres/repositories", () => ({
  getStoreSettingsRow: vi.fn(),
  getScoreById: vi.fn(),
}));

vi.mock("@/server/infrastructure/s3/storage", () => ({
  uploadPrivateObject: vi.fn(),
}));

vi.mock("@/server/infrastructure/voyage/embeddings", () => ({
  embedTexts: vi.fn(),
  toPgVectorLiteral: vi.fn(),
}));

vi.mock("@/server/infrastructure/observability/logger", () => ({
  extractTraceFromRequest: vi.fn().mockReturnValue({
    traceparent: "00-11111111111111111111111111111111-1111111111111111-01",
    traceId: "11111111111111111111111111111111",
    spanId: "1111111111111111",
  }),
  logWarn: vi.fn(),
  logError: vi.fn(),
}));

import { POST as createScore } from "@/app/api/admin/scores/route";
import { POST as createCoupon } from "@/app/api/admin/coupons/route";
import { PATCH as patchSettings } from "@/app/api/admin/settings/route";
import { POST as createProvider } from "@/app/api/admin/ai/providers/route";

describe("Admin CRUD Endpoints — RBAC & Zod Validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks non-admin access across all admin CRUD routes (403)", async () => {
    const adminRoutes = [
      () => createScore(new Request("http://localhost:3099/api/admin/scores", { method: "POST" })),
      () =>
        createCoupon(
          new Request("http://localhost:3099/api/admin/coupons", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code: "TEST", discountPercent: 10 }),
          })
        ),
      () =>
        patchSettings(
          new Request("http://localhost:3099/api/admin/settings", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ storeName: "Hack" }),
          })
        ),
      () =>
        createProvider(
          new Request("http://localhost:3099/api/admin/ai/providers", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: "X", kind: "openai", apiKey: "sk-1234" }),
          })
        ),
    ];

    for (const invoke of adminRoutes) {
      mockRequireAdmin.mockRejectedValueOnce(new ForbiddenError("Admin required."));
      const res = await invoke();
      expect(res.status).toBe(403);
    }
  });

  it("rejects malformed payloads with 422 RFC 9457 when authenticated as admin", async () => {
    mockRequireAdmin.mockResolvedValue({
      id: "admin-1",
      email: "owner@solstave.com",
      name: "Owner",
      role: "admin",
    });

    const badCoupon = await createCoupon(
      new Request("http://localhost:3099/api/admin/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: "X", discountPercent: 999 }),
      })
    );
    expect(badCoupon.status).toBe(422);

    const badSettings = await patchSettings(
      new Request("http://localhost:3099/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unknownField: true }),
      })
    );
    expect(badSettings.status).toBe(422);

    const badProvider = await createProvider(
      new Request("http://localhost:3099/api/admin/ai/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "X", kind: "invalid", apiKey: "1" }),
      })
    );
    expect(badProvider.status).toBe(422);
  });
});
