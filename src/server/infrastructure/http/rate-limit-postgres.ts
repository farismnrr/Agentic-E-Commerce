import { RateLimitError } from "@/server/domain/errors";
import { query } from "@/server/infrastructure/postgres/db";
import { enforceRateLimit, extractClientIp } from "@/server/infrastructure/http/rfc9457";

/**
 * Atomic PostgreSQL-backed distributed rate limiter for multi-instance deployments.
 * Uses a single INSERT ... ON CONFLICT upsert per request to increment or reset the window.
 * Supports explicit opt-in `RATE_LIMIT_STORE=memory` for isolated unit tests without DB.
 */
export async function enforceDistributedRateLimit(
  req: Request,
  bucket: string,
  maxRequests: number,
  windowMs: number,
  subjectKey?: string
): Promise<void> {
  if (process.env.RATE_LIMIT_STORE?.trim().toLowerCase() === "memory") {
    enforceRateLimit(req, bucket, maxRequests, windowMs);
    return;
  }

  const identity = subjectKey?.trim() || extractClientIp(req);
  const key = `${bucket}:${identity}`;

  const rows = await query<{ count: number }>(
    `INSERT INTO rate_limit_buckets (key, count, reset_at)
     VALUES ($1, 1, NOW() + ($2 || ' milliseconds')::interval)
     ON CONFLICT (key) DO UPDATE SET
       count = CASE
         WHEN rate_limit_buckets.reset_at <= NOW() THEN 1
         ELSE rate_limit_buckets.count + 1
       END,
       reset_at = CASE
         WHEN rate_limit_buckets.reset_at <= NOW() THEN NOW() + ($2 || ' milliseconds')::interval
         ELSE rate_limit_buckets.reset_at
       END
     RETURNING count`,
    [key, String(windowMs)]
  );

  const count = rows[0]?.count ?? 1;
  if (count > maxRequests) {
    throw new RateLimitError(`Rate limit exceeded for ${bucket}. Try again later.`);
  }
}

export async function pruneExpiredRateLimitBuckets(): Promise<number> {
  const rows = await query<{ key: string }>(
    `DELETE FROM rate_limit_buckets WHERE reset_at <= NOW() RETURNING key`
  );
  return rows.length;
}
