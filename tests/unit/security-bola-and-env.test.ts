import { beforeEach, describe, expect, it, vi } from "vitest";
import { RateLimitError, UnauthorizedError } from "@/server/domain/errors";
import {
  buildSanitizedCliEnv,
  CliConcurrencyLimiter,
} from "@/server/infrastructure/ai/runner";

const {
  mockRequireAuth,
  mockGetOptionalSession,
  mockQueryOne,
  mockGetStoreSettingsRow,
  mockGetPrivateDownloadSignedUrl,
} = vi.hoisted(() => ({
  mockRequireAuth: vi.fn(),
  mockGetOptionalSession: vi.fn(),
  mockQueryOne: vi.fn(),
  mockGetStoreSettingsRow: vi.fn(),
  mockGetPrivateDownloadSignedUrl: vi.fn(),
}));

vi.mock("@/server/infrastructure/auth/jwt", () => ({
  requireAuth: mockRequireAuth,
  getOptionalSession: mockGetOptionalSession,
}));

vi.mock("@/server/infrastructure/postgres/db", () => ({
  queryOne: mockQueryOne,
}));

vi.mock("@/server/infrastructure/postgres/repositories", () => ({
  getStoreSettingsRow: mockGetStoreSettingsRow,
}));

vi.mock("@/server/infrastructure/s3/storage", () => ({
  getPrivateDownloadSignedUrl: mockGetPrivateDownloadSignedUrl,
  getPrivateObjectStream: vi.fn(),
}));

import { GET } from "@/app/api/scores/[id]/download/route";

describe("OWASP API1 (BOLA) — GET /api/scores/[id]/download", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetStoreSettingsRow.mockResolvedValue({ signed_url_minutes: 15 });
    mockGetPrivateDownloadSignedUrl.mockResolvedValue("https://minio.local/signed.pdf");
  });

  it("returns 401 when unauthenticated user requests a paid score", async () => {
    mockQueryOne.mockResolvedValueOnce({
      id: "unravel-tokyo-ghoul-full",
      catalog_no: "SL-2001",
      is_free: false,
      private_pdf_key: "scores/unravel.pdf",
    });
    mockRequireAuth.mockRejectedValueOnce(new UnauthorizedError());

    const req = new Request("http://localhost:3099/api/scores/unravel-tokyo-ghoul-full/download?mode=signed-url");
    const res = await GET(req, { params: Promise.resolve({ id: "unravel-tokyo-ghoul-full" }) });
    expect(res.status).toBe(401);
  });

  it("returns 403 Forbidden when User B requests a paid score owned only by User A", async () => {
    mockQueryOne
      .mockResolvedValueOnce({
        id: "unravel-tokyo-ghoul-full",
        catalog_no: "SL-2001",
        is_free: false,
        private_pdf_key: "scores/unravel.pdf",
      })
      .mockResolvedValueOnce(null); // No active entitlement for user-b

    mockRequireAuth.mockResolvedValueOnce({
      id: "user-b",
      email: "b@solstave.com",
      name: "User B",
      role: "customer",
    });

    const req = new Request("http://localhost:3099/api/scores/unravel-tokyo-ghoul-full/download?mode=signed-url");
    const res = await GET(req, { params: Promise.resolve({ id: "unravel-tokyo-ghoul-full" }) });
    expect(res.status).toBe(403);
    expect(mockGetPrivateDownloadSignedUrl).not.toHaveBeenCalled();
  });

  it("returns 200 signed URL when User A has an active entitlement", async () => {
    mockQueryOne
      .mockResolvedValueOnce({
        id: "unravel-tokyo-ghoul-full",
        catalog_no: "SL-2001",
        is_free: false,
        private_pdf_key: "scores/unravel.pdf",
      })
      .mockResolvedValueOnce({ score_id: "unravel-tokyo-ghoul-full" });

    mockRequireAuth.mockResolvedValueOnce({
      id: "user-a",
      email: "a@solstave.com",
      name: "User A",
      role: "customer",
    });

    const req = new Request("http://localhost:3099/api/scores/unravel-tokyo-ghoul-full/download?mode=signed-url");
    const res = await GET(req, { params: Promise.resolve({ id: "unravel-tokyo-ghoul-full" }) });
    expect(res.status).toBe(200);
    const json = (await res.json()) as { url: string };
    expect(json.url).toBe("https://minio.local/signed.pdf");
  });

  it("allows free score download without authentication", async () => {
    mockQueryOne.mockResolvedValueOnce({
      id: "clair-de-lune-piano-starter",
      catalog_no: "SL-1001",
      is_free: true,
      private_pdf_key: "scores/clair.pdf",
    });
    mockGetOptionalSession.mockResolvedValueOnce(null);

    const req = new Request("http://localhost:3099/api/scores/clair-de-lune-piano-starter/download?mode=signed-url");
    const res = await GET(req, { params: Promise.resolve({ id: "clair-de-lune-piano-starter" }) });
    expect(res.status).toBe(200);
  });
});

describe("CLI Runtime Security Hardening", () => {
  it("buildSanitizedCliEnv strips all application secrets and keeps only safe env vars", () => {
    const fakeProcessEnv: NodeJS.ProcessEnv = {
      PATH: "/usr/local/bin:/usr/bin",
      LANG: "en_US.UTF-8",
      NODE_ENV: "production",
      DATABASE_URL: "postgres://user:pass@shared-postgres:5432/sheetmusic_db",
      MIDTRANS_SERVER_KEY: "Mid-server-super-secret",
      JWT_SECRET: "super-jwt-secret",
      APP_ENCRYPTION_KEY: "super-aes-key",
      S3_SECRET_KEY: "minio-secret",
      VOYAGE_API_KEY: "pa-secret",
    };

    const clean = buildSanitizedCliEnv({ HOME: "/data/ai-plans/claude" }, fakeProcessEnv);

    expect(clean.PATH).toBe("/usr/local/bin:/usr/bin");
    expect(clean.HOME).toBe("/data/ai-plans/claude");
    expect(clean.DATABASE_URL).toBeUndefined();
    expect(clean.MIDTRANS_SERVER_KEY).toBeUndefined();
    expect(clean.JWT_SECRET).toBeUndefined();
    expect(clean.APP_ENCRYPTION_KEY).toBeUndefined();
    expect(clean.S3_SECRET_KEY).toBeUndefined();
    expect(clean.VOYAGE_API_KEY).toBeUndefined();
  });

  it("CliConcurrencyLimiter enforces max concurrency and releases slots after errors", async () => {
    const limiter = new CliConcurrencyLimiter(1);
    let releaseFirst!: () => void;
    const firstPromise = limiter.run(
      () =>
        new Promise<string>((resolve) => {
          releaseFirst = () => resolve("done");
        })
    );

    await expect(limiter.run(async () => "second")).rejects.toThrow(RateLimitError);
    releaseFirst();
    await expect(firstPromise).resolves.toBe("done");
    expect(limiter.activeCount).toBe(0);

    await expect(
      limiter.run(async () => {
        throw new Error("boom");
      })
    ).rejects.toThrow("boom");
    expect(limiter.activeCount).toBe(0);
  });
});
