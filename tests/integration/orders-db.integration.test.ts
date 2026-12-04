import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { applyOrderStatusTransition } from "@/server/application/orders";
import { RateLimitError } from "@/server/domain/errors";
import {
  enforceDistributedRateLimit,
  pruneExpiredRateLimitBuckets,
} from "@/server/infrastructure/http/rate-limit-postgres";
import { getPool, resetPoolForTests } from "@/server/infrastructure/postgres/db";

vi.mock("@/server/infrastructure/mail/mailer", () => ({
  sendOrderReceiptEmail: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/server/infrastructure/s3/storage", () => ({
  getPrivateDownloadSignedUrl: vi
    .fn()
    .mockResolvedValue("https://minio.local/test-signed.pdf"),
}));

const runDbTests = process.env.RUN_DB_INTEGRATION_TESTS === "1";

describe.skipIf(!runDbTests)(
  "PostgreSQL Isolated Schema Integration (solstave_test)",
  () => {
    const testOrderId = `SL-TEST-${Date.now()}`;
    let testUserId = "";

    beforeAll(async () => {
      if (process.env.DB_SCHEMA !== "solstave_test") {
        throw new Error(
          `Refusing to run DB integration test outside solstave_test schema (got "${process.env.DB_SCHEMA}")`
        );
      }
      const pool = getPool();
      const schemaRes = await pool.query<{ current_schema: string }>(
        `SELECT current_schema()`
      );
      if (schemaRes.rows[0]?.current_schema !== "solstave_test") {
        throw new Error(
          `Expected current_schema() = solstave_test, got ${schemaRes.rows[0]?.current_schema}`
        );
      }

      const userRes = await pool.query<{ id: string }>(
        `SELECT id FROM users WHERE email = 'customer@solstave.com'`
      );
      testUserId = userRes.rows[0].id;

      await pool.query(
        `UPDATE coupons SET usage_count = 0 WHERE code = 'WELCOME15'`
      );
      await pool.query(
        `DELETE FROM entitlements WHERE user_id = $1 AND score_id = 'gymnopedie-no1-piano'`,
        [testUserId]
      );
      await pool.query(
        `INSERT INTO orders (id, user_id, total_idr, discount_idr, coupon_code, status, payment_method)
         VALUES ($1, $2, 24650, 4350, 'WELCOME15', 'Pending', 'Midtrans Snap')`,
        [testOrderId, testUserId]
      );
      await pool.query(
        `INSERT INTO order_items (order_id, score_id, title, catalog_no, license_tier, price_idr)
         VALUES ($1, 'gymnopedie-no1-piano', 'Gymnopédie No. 1', 'SL-1002', 'personal', 29000)`,
        [testOrderId]
      );
    });

    afterAll(async () => {
      const pool = getPool();
      await pool.query(`DELETE FROM orders WHERE id = $1`, [testOrderId]);
      await pool.query(
        `DELETE FROM entitlements WHERE user_id = $1 AND score_id = 'gymnopedie-no1-piano'`,
        [testUserId]
      );
      await resetPoolForTests();
    });

    it("handles concurrent duplicate Settled webhooks and out-of-order Expired/Pending safely", async () => {
      const [r1, r2] = await Promise.all([
        applyOrderStatusTransition({
          orderId: testOrderId,
          nextStatus: "Settled",
          paymentMethod: "qris",
          midtransTxId: "tx-concurrent-1",
        }),
        applyOrderStatusTransition({
          orderId: testOrderId,
          nextStatus: "Settled",
          paymentMethod: "qris",
          midtransTxId: "tx-concurrent-1",
        }),
      ]);

      const changedCount = [r1, r2].filter((r) => r.changed).length;
      expect(changedCount).toBe(1);

      const pool = getPool();
      const couponRes = await pool.query<{ usage_count: number }>(
        `SELECT usage_count FROM coupons WHERE code = 'WELCOME15'`
      );
      expect(couponRes.rows[0].usage_count).toBe(1);

      // Out-of-order Expired & Pending webhooks must NOT revert Settled
      const expiredRes = await applyOrderStatusTransition({
        orderId: testOrderId,
        nextStatus: "Expired",
      });
      expect(expiredRes).toEqual({
        orderId: testOrderId,
        status: "Settled",
        changed: false,
        ignored: true,
        reason: "invalid_transition",
      });

      const pendingRes = await applyOrderStatusTransition({
        orderId: testOrderId,
        nextStatus: "Pending",
      });
      expect(pendingRes.status).toBe("Settled");
      expect(pendingRes.ignored).toBe(true);

      const entRes = await pool.query<{ revoked_at: Date | null }>(
        `SELECT revoked_at FROM entitlements WHERE user_id = $1 AND score_id = 'gymnopedie-no1-piano'`,
        [testUserId]
      );
      expect(entRes.rows).toHaveLength(1);
      expect(entRes.rows[0].revoked_at).toBeNull();
    });

    it("enforces distributed PostgreSQL rate limiting across concurrent requests", async () => {
      const pool = getPool();
      const subject = `test-user-${Date.now()}`;
      const req = new Request("http://localhost:3099/api/ai/assistant");

      await enforceDistributedRateLimit(req, "ai:test", 2, 60_000, subject);
      await enforceDistributedRateLimit(req, "ai:test", 2, 60_000, subject);
      await expect(
        enforceDistributedRateLimit(req, "ai:test", 2, 60_000, subject)
      ).rejects.toThrow(RateLimitError);

      await pool.query(`DELETE FROM rate_limit_buckets WHERE key = $1`, [
        `ai:test:${subject}`,
      ]);
      await pruneExpiredRateLimitBuckets();
    });
  }
);
