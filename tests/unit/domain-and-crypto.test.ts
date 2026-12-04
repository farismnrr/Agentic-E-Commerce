import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  BadGatewayError,
  BadRequestError,
  NotFoundError,
  RateLimitError,
} from "@/server/domain/errors";
import { validateToolCall } from "@/server/domain/ai/agent-tools";
import {
  extractQueryFacets,
  filterAndRankCandidates,
  resolveConversationalFacets,
} from "@/server/domain/ai/catalog-retrieval";
import {
  decryptSecret,
  encryptSecret,
  validateLocalGatewayUrl,
} from "@/server/infrastructure/crypto/aes";
import {
  generateDeterministicMockEmbedding,
  toPgVectorLiteral,
} from "@/server/infrastructure/voyage/embeddings";
import {
  enforceRateLimitWithStore,
  handleApiError,
  InMemoryRateLimitStore,
  parseJsonBody,
} from "@/server/infrastructure/http/rfc9457";

const { mockQuery } = vi.hoisted(() => ({
  mockQuery: vi.fn(),
}));

vi.mock("@/server/infrastructure/postgres/db", () => ({
  query: mockQuery,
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

import {
  enforceDistributedRateLimit,
  pruneExpiredRateLimitBuckets,
} from "@/server/infrastructure/http/rate-limit-postgres";
import {
  createMidtransSnapTransaction,
  getMidtransTransactionStatus,
} from "@/server/infrastructure/midtrans/client";
import { embedTexts } from "@/server/infrastructure/voyage/embeddings";

describe("Catalog Retrieval & Agent Tools", () => {
  it("extracts facets, carries over multi-turn context, and ranks candidates", () => {
    const f1 = extractQueryFacets("free beginner solo piano anime under 50k");
    expect(f1.priceType).toBe("free");
    expect(f1.difficulty).toBe("Beginner");
    expect(f1.exactInstrument).toBe("Solo Piano");
    expect(f1.eraHint).toBe("anime");
    expect(f1.maxBudget).toBe(50000);

    const f2 = extractQueryFacets("paid intermediate jazz piano game");
    expect(f2.priceType).toBe("paid");
    expect(f2.difficulty).toBe("Intermediate");
    expect(f2.exactInstrument).toBe("Jazz Piano");
    expect(f2.eraHint).toBe("game");

    const f3 = extractQueryFacets("advanced classical guitar indonesian");
    expect(f3.difficulty).toBe("Advanced");
    expect(f3.exactInstrument).toBe("Classical Guitar");
    expect(f3.eraHint).toBe("indonesian");

    const f4 = extractQueryFacets("concert violin j-pop");
    expect(f4.difficulty).toBe("Concert");
    expect(f4.instrument).toBe("violin");
    expect(f4.eraHint).toBe("j-pop");

    const conv = resolveConversationalFacets("how about free?", [
      { role: "user", text: "Recommend beginner solo piano" },
    ]);
    expect(conv.facets.difficulty).toBe("Beginner");
    expect(conv.facets.exactInstrument).toBe("Solo Piano");
    expect(conv.facets.priceType).toBe("free");

    const candidates = [
      {
        id: "1",
        title: "Unravel",
        composer: "TK",
        era: "Anime",
        instrument: "Solo Piano",
        difficulty: "Concert",
        priceIdr: 65000,
        isFree: false,
        description: "Concert anime piano",
        similarity: 0.88,
      },
      {
        id: "2",
        title: "Clair de Lune",
        composer: "Debussy",
        era: "Classical",
        instrument: "Solo Piano",
        difficulty: "Beginner",
        priceIdr: 0,
        isFree: true,
        description: "Beginner piano",
        similarity: 0.72,
      },
    ];

    const named = filterAndRankCandidates(
      candidates,
      extractQueryFacets("Unravel")
    );
    expect(named.map((s) => s.id)).toEqual(["1"]);

    const faceted = filterAndRankCandidates(candidates, conv.facets);
    expect(faceted.map((s) => s.id)).toEqual(["2"]);

    const mixedCandidates = [
      {
        id: "genshin-1",
        title: "Fathomless Swirls in the Forest (Genshin Impact OST)",
        composer: "HOYO-MiX",
        era: "Game OST",
        instrument: "Solo Piano",
        difficulty: "Intermediate",
        priceIdr: 39000,
        isFree: false,
        description: "Genshin Impact intermediate solo piano",
        similarity: 0.65,
      },
      {
        id: "anime-1",
        title: "Otouto Mitai na Sonzai (Your Lie in April OST)",
        composer: "Masaru Yokoyama",
        era: "Anime OST",
        instrument: "Solo Piano",
        difficulty: "Intermediate",
        priceIdr: 35000,
        isFree: false,
        description: "Anime OST intermediate solo piano",
        similarity: 0.72,
      },
    ];
    const genshinOrAnime = filterAndRankCandidates(
      mixedCandidates,
      extractQueryFacets("Intermediate Genshin Impact or anime piano")
    );
    expect(genshinOrAnime.map((s) => s.id)).toEqual(["genshin-1", "anime-1"]);

    const minecraft = filterAndRankCandidates(
      mixedCandidates,
      extractQueryFacets("Minecraft piano")
    );
    expect(minecraft).toEqual([]);

    const browseEn = filterAndRankCandidates(
      mixedCandidates,
      extractQueryFacets("what scores do you have?")
    );
    expect(browseEn.length).toBe(2);

    const browseId = filterAndRankCandidates(
      mixedCandidates,
      extractQueryFacets("ada lagu apa aja?")
    );
    expect(browseId.length).toBe(2);
  });

  it("validates all 4 allowed agent tools and rejects invalid/unauthorized calls", () => {
    expect(
      validateToolCall("search_catalog", { query: "piano" }).ok
    ).toBe(true);
    expect(
      validateToolCall("get_score_details", { catalogNo: "SL-2001" }).ok
    ).toBe(true);
    expect(
      validateToolCall("get_score_details", {}).ok
    ).toBe(false);
    expect(
      validateToolCall("compare_scores", { scoreIds: ["a", "b"] }).ok
    ).toBe(true);
    expect(
      validateToolCall("compare_scores", { scoreIds: ["only-one"] }).ok
    ).toBe(false);
    expect(
      validateToolCall("propose_add_to_cart", { scoreId: "a" }).ok
    ).toBe(true);
    expect(
      validateToolCall("execute_sql", { sql: "DROP TABLE orders" }).ok
    ).toBe(false);
  });
});

describe("AES-256-GCM Encryption & SSRF URL Validation", () => {
  const origSecret = process.env.AI_KEY_ENCRYPTION_SECRET;

  beforeEach(() => {
    process.env.AI_KEY_ENCRYPTION_SECRET = "test-encryption-secret-32-chars!!";
  });

  afterEach(() => {
    process.env.AI_KEY_ENCRYPTION_SECRET = origSecret;
  });

  it("encrypts and decrypts secrets and rejects tampering or malformed payloads", () => {
    const encrypted = encryptSecret("sk-ant-secret-key");
    expect(encrypted.split(":")).toHaveLength(3);
    expect(decryptSecret(encrypted)).toBe("sk-ant-secret-key");

    const parts = encrypted.split(":");
    parts[2] = Buffer.from("tampered").toString("base64");
    expect(() => decryptSecret(parts.join(":"))).toThrow();
    expect(() => decryptSecret("not-valid")).toThrow("Invalid encrypted secret format");

    delete process.env.AI_KEY_ENCRYPTION_SECRET;
    expect(() => encryptSecret("x")).toThrow("AI_KEY_ENCRYPTION_SECRET");
  });

  it("enforces localhost SSRF allowlist for compatible gateways", () => {
    expect(validateLocalGatewayUrl("http://localhost:11434/v1/")).toBe(
      "http://localhost:11434/v1"
    );
    expect(validateLocalGatewayUrl("http://127.0.0.1:8000")).toBe(
      "http://127.0.0.1:8000"
    );
    expect(() => validateLocalGatewayUrl("not a url")).toThrow(BadRequestError);
    expect(() => validateLocalGatewayUrl("file:///etc/passwd")).toThrow(BadRequestError);
    expect(() => validateLocalGatewayUrl("http://169.254.169.254/latest/meta-data")).toThrow(
      BadRequestError
    );
    expect(() => validateLocalGatewayUrl("http://10.0.0.5:8080")).toThrow(BadRequestError);
  });
});

describe("Deterministic Mock Embeddings & Voyage Guard", () => {
  const origProvider = process.env.EMBEDDING_PROVIDER;
  const origKey = process.env.VOYAGE_API_KEY;

  afterEach(() => {
    process.env.EMBEDDING_PROVIDER = origProvider;
    process.env.VOYAGE_API_KEY = origKey;
  });

  it("generates unit-norm deterministic 1024-dim vectors and pgvector literals", async () => {
    const v1 = generateDeterministicMockEmbedding("beginner solo piano debussy");
    const v2 = generateDeterministicMockEmbedding("beginner solo piano debussy");
    expect(v1).toHaveLength(1024);
    expect(v1).toEqual(v2);

    const norm = Math.sqrt(v1.reduce((acc, x) => acc + x * x, 0));
    expect(norm).toBeCloseTo(1, 2);
    expect(toPgVectorLiteral([0.1, 0.2])).toBe("[0.1,0.2]");

    process.env.EMBEDDING_PROVIDER = "mock";
    const embedded = await embedTexts(["piano", "guitar"], "query");
    expect(embedded).toHaveLength(2);
    expect(embedded[0]).toHaveLength(1024);

    delete process.env.EMBEDDING_PROVIDER;
    delete process.env.VOYAGE_API_KEY;
    await expect(embedTexts(["piano"], "query")).rejects.toThrow("VOYAGE_API_KEY");

    process.env.VOYAGE_API_KEY = "pa-test-voyage";
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              { index: 1, embedding: [0.3, 0.4] },
              { index: 0, embedding: [0.1, 0.2] },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(new Response("Unauthorized", { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const apiRes = await embedTexts(["a", "b"], "document");
    expect(apiRes).toEqual([
      [0.1, 0.2],
      [0.3, 0.4],
    ]);
    await expect(embedTexts(["a"], "query")).rejects.toThrow("Voyage AI embedding failed");
    await expect(embedTexts(["a"], "query")).rejects.toThrow("unexpected embedding count");
    vi.unstubAllGlobals();
  });
});

describe("Distributed PostgreSQL Rate Limiter & RFC 9457 Error Mapping", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows within quota, throws RateLimitError over quota, and prunes expired buckets", async () => {
    const req = new Request("http://localhost:3099/api/ai/assistant");
    mockQuery.mockResolvedValueOnce([{ count: 2 }]);
    await expect(
      enforceDistributedRateLimit(req, "ai:assistant", 5, 60_000)
    ).resolves.toBeUndefined();

    mockQuery.mockResolvedValueOnce([{ count: 6 }]);
    await expect(
      enforceDistributedRateLimit(req, "ai:assistant", 5, 60_000)
    ).rejects.toThrow(RateLimitError);

    mockQuery.mockResolvedValueOnce([{ key: "a" }, { key: "b" }]);
    await expect(pruneExpiredRateLimitBuckets()).resolves.toBe(2);
  });

  it("maps DomainError, ZodError, malformed JSON, and unhandled errors to RFC 9457", async () => {
    const req = new Request("http://localhost:3099/api/checkout", { method: "POST" });

    const r404 = handleApiError(new NotFoundError("Missing score"), req);
    expect(r404.status).toBe(404);

    const r502 = handleApiError(new BadGatewayError("Upstream secret detail"), req);
    expect(r502.status).toBe(502);
    const j502 = (await r502.json()) as { detail: string };
    expect(j502.detail).not.toContain("Upstream secret detail");

    const schema = z.object({ a: z.number() });
    let zodErr: unknown;
    try {
      schema.parse({ a: "bad" });
    } catch (e) {
      zodErr = e;
    }
    const r422 = handleApiError(zodErr, req);
    expect(r422.status).toBe(422);

    const r500 = handleApiError(new Error("DB password leaked"), req);
    expect(r500.status).toBe(500);
    const j500 = (await r500.json()) as { detail: string };
    expect(j500.detail).not.toContain("DB password leaked");

    const badJsonReq = new Request("http://localhost:3099/api/checkout", {
      method: "POST",
      body: "{bad",
    });
    await expect(parseJsonBody(badJsonReq, (d) => d)).rejects.toThrow(
      "Request body must be valid JSON."
    );

    const store = new InMemoryRateLimitStore();
    store.set("expired", { count: 1, resetAt: Date.now() - 1000 });
    store.set("active", { count: 1, resetAt: Date.now() + 60_000 });
    store.prune(Date.now(), 2);
    expect(store.get("expired")).toBeUndefined();

    store.set("active-2", { count: 1, resetAt: Date.now() + 60_000 });
    store.prune(Date.now(), 2);
    expect(store.get("active")).toBeUndefined();
    enforceRateLimitWithStore(store, "k", 2, 60_000);
  });
});

describe("Midtrans HTTP Client", () => {
  const origServerKey = process.env.MIDTRANS_SERVER_KEY;
  const origAppUrl = process.env.NEXT_PUBLIC_SERVER_URL;

  beforeEach(() => {
    process.env.MIDTRANS_SERVER_KEY = "SB-Mid-server-test";
    process.env.NEXT_PUBLIC_SERVER_URL = "http://localhost:3099";
  });

  afterEach(() => {
    process.env.MIDTRANS_SERVER_KEY = origServerKey;
    process.env.NEXT_PUBLIC_SERVER_URL = origAppUrl;
    vi.unstubAllGlobals();
  });

  it("creates Snap transactions and handles Midtrans status checks", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ token: "snap-tok-1", redirect_url: "https://app.sandbox.midtrans.com/snap/v2/vtweb/1" }),
          { status: 201 }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status_code: "404" }), { status: 404 })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status_code: "200",
            transaction_status: "settlement",
            payment_type: "qris",
            transaction_id: "tx-1",
          }),
          { status: 200 }
        )
      );
    vi.stubGlobal("fetch", fetchMock);

    const snap = await createMidtransSnapTransaction({
      orderId: "SL-1",
      grossAmount: 65000,
      customerName: "Alice",
      customerEmail: "alice@solstave.com",
      items: [{ id: "s1", name: "Unravel", price: 65000, quantity: 1 }],
      isProduction: false,
    });
    expect(snap.token).toBe("snap-tok-1");

    expect(await getMidtransTransactionStatus("SL-404", false)).toBeNull();
    const status = await getMidtransTransactionStatus("SL-1", true);
    expect(status?.transactionStatus).toBe("settlement");

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error_messages: ["Bad Snap"] }), { status: 400 })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status_message: "Gateway error" }), { status: 502 })
      );

    await expect(
      createMidtransSnapTransaction({
        orderId: "SL-ERR",
        grossAmount: 65000,
        customerName: "Alice",
        customerEmail: "alice@solstave.com",
        items: [{ id: "s1", name: "Unravel", price: 65000, quantity: 1 }],
        isProduction: true,
      })
    ).rejects.toThrow(BadGatewayError);

    await expect(getMidtransTransactionStatus("SL-ERR", false)).rejects.toThrow(
      BadGatewayError
    );
  });
});
