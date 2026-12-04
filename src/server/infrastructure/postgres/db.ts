import { Pool, type PoolClient, type QueryResultRow } from "pg";
import {
  getActiveTraceContext,
  logError,
  W3C_TRACEPARENT_RE,
} from "@/server/infrastructure/observability/logger";

const globalForPg = globalThis as unknown as {
  __solstavePgPool?: Pool;
};

const DB_SCHEMA_RE = /^[a-z_][a-z0-9_]{0,62}$/;

export function getValidatedDbSchema(): string | null {
  const schema = process.env.DB_SCHEMA?.trim();
  if (!schema) return null;
  if (!DB_SCHEMA_RE.test(schema)) {
    throw new Error(
      `Invalid DB_SCHEMA "${schema}". Must match ^[a-z_][a-z0-9_]{0,62}$.`
    );
  }
  return schema;
}

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is required");
  }
  const schema = getValidatedDbSchema();
  return new Pool({
    connectionString,
    ...(schema && schema !== "public"
      ? { options: `--search_path=${schema},public` }
      : {}),
    max: 15,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
}

export function getPool(): Pool {
  if (!globalForPg.__solstavePgPool) {
    globalForPg.__solstavePgPool = createPool();
  }
  return globalForPg.__solstavePgPool;
}

export async function resetPoolForTests(): Promise<void> {
  if (globalForPg.__solstavePgPool) {
    await globalForPg.__solstavePgPool.end();
    globalForPg.__solstavePgPool = undefined;
  }
}

export function appendSqlCommenter(sql: string, traceparent: string): string {
  const safeTrace = W3C_TRACEPARENT_RE.test(traceparent)
    ? traceparent
    : "00-00000000000000000000000000000001-0000000000000001-01";
  return `${sql} /*traceparent='${safeTrace}',service='solstave-web'*/`;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  const trace = await getActiveTraceContext();
  const annotatedSql = appendSqlCommenter(sql, trace.traceparent);
  const start = Date.now();
  try {
    const result = await getPool().query<T>(annotatedSql, params);
    return result.rows;
  } catch (err) {
    logError({
      trace,
      category: "DATABASE",
      action: "PG_QUERY_FAILED",
      message: "PostgreSQL query failed",
      db: {
        durationMs: Date.now() - start,
        statement: sql.replace(/\s+/g, " ").trim().slice(0, 120),
      },
      error: {
        name: err instanceof Error ? err.name : "DatabaseError",
        message: err instanceof Error ? err.message : "Unknown database error",
        stack: err instanceof Error ? err.stack : undefined,
      },
    });
    throw err;
  }
}

export async function queryOne<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  params: unknown[] = []
): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] ?? null;
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const trace = await getActiveTraceContext();
  const client = await getPool().connect();
  const origQuery = client.query.bind(client) as (...args: unknown[]) => Promise<unknown>;

  // Wrap client.query so every string SQL statement inside the transaction carries SQLCommenter
  const tracedClient = new Proxy(client, {
    get(target, prop, receiver) {
      if (prop === "query") {
        return (...args: unknown[]) => {
          if (typeof args[0] === "string") {
            args[0] = appendSqlCommenter(args[0], trace.traceparent);
          } else if (args[0] && typeof args[0] === "object" && "text" in args[0]) {
            const cfg = args[0] as { text: string };
            args[0] = { ...cfg, text: appendSqlCommenter(cfg.text, trace.traceparent) };
          }
          return origQuery(...args);
        };
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });

  try {
    await origQuery("BEGIN");
    await origQuery(`SELECT set_config('application_name', $1, true)`, [
      `solstave:${trace.traceId.slice(0, 32)}`,
    ]);
    const result = await fn(tracedClient);
    await origQuery("COMMIT");
    return result;
  } catch (err) {
    await origQuery("ROLLBACK");
    logError({
      trace,
      category: "DATABASE",
      action: "PG_TRANSACTION_ROLLBACK",
      message: "PostgreSQL transaction rolled back",
      error: {
        name: err instanceof Error ? err.name : "DatabaseTransactionError",
        message: err instanceof Error ? err.message : "Unknown transaction error",
        stack: err instanceof Error ? err.stack : undefined,
      },
    });
    throw err;
  } finally {
    client.release();
  }
}
