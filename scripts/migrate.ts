import { readFileSync } from "node:fs";
import { getPool } from "../src/server/infrastructure/postgres/db";

const MIGRATION_SQL = readFileSync(
  new URL("./migrations/001-initial.sql", import.meta.url),
  "utf8"
);

async function main() {
  const pool = getPool();
  try {
    await pool.query(MIGRATION_SQL);
    const { rows } = await pool.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name`
    );
    console.log("MIGRATED_TABLES:", rows.map((r) => r.table_name));
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("MIGRATION_FAILED:", err);
  process.exit(1);
});
