import { getPool } from "../src/server/infrastructure/postgres/db";

const MIGRATION_SQL = `
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('customer', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS oauth_codes (
  code_hash TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_challenge TEXT NOT NULL,
  code_challenge_method TEXT NOT NULL CHECK (code_challenge_method = 'S256'),
  redirect_uri TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS collections (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  subtitle TEXT NOT NULL,
  image_key TEXT NOT NULL,
  featured_on_home BOOLEAN NOT NULL DEFAULT TRUE,
  span TEXT NOT NULL CHECK (span IN ('md:col-span-2', 'md:col-span-1')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS scores (
  id TEXT PRIMARY KEY,
  catalog_no TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  composer TEXT NOT NULL,
  arranger TEXT NOT NULL,
  era TEXT NOT NULL,
  instrument TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK (difficulty IN ('Beginner', 'Intermediate', 'Advanced', 'Concert')),
  key_signature TEXT NOT NULL,
  tempo_bpm INTEGER NOT NULL DEFAULT 80,
  pages INTEGER NOT NULL DEFAULT 1,
  price_idr INTEGER NOT NULL DEFAULT 0,
  is_free BOOLEAN NOT NULL DEFAULT FALSE,
  description TEXT NOT NULL,
  edition_notes TEXT NOT NULL,
  preview_image_key TEXT NOT NULL,
  private_pdf_key TEXT NOT NULL,
  embedding vector(1024),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS scores_embedding_hnsw_idx
  ON scores USING hnsw (embedding vector_cosine_ops);

CREATE TABLE IF NOT EXISTS collection_scores (
  collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  score_id TEXT NOT NULL REFERENCES scores(id) ON DELETE CASCADE,
  PRIMARY KEY (collection_id, score_id)
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  total_idr INTEGER NOT NULL,
  discount_idr INTEGER NOT NULL DEFAULT 0,
  coupon_code TEXT,
  status TEXT NOT NULL CHECK (status IN ('Pending', 'Settled', 'Refunded', 'Expired')),
  payment_method TEXT NOT NULL,
  midtrans_tx_id TEXT,
  midtrans_snap_token TEXT,
  midtrans_redirect_url TEXT,
  settled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS orders_user_id_idx ON orders(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  score_id TEXT NOT NULL REFERENCES scores(id) ON DELETE RESTRICT,
  title TEXT NOT NULL,
  catalog_no TEXT NOT NULL,
  license_tier TEXT NOT NULL CHECK (license_tier IN ('personal', 'performance', 'ensemble')),
  price_idr INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS entitlements (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  score_id TEXT NOT NULL REFERENCES scores(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  PRIMARY KEY (user_id, score_id)
);

CREATE TABLE IF NOT EXISTS saved_scores (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  score_id TEXT NOT NULL REFERENCES scores(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, score_id)
);

CREATE TABLE IF NOT EXISTS coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  discount_percent INTEGER NOT NULL CHECK (discount_percent BETWEEN 1 AND 95),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  usage_count INTEGER NOT NULL DEFAULT 0,
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS store_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  store_name TEXT NOT NULL,
  support_email TEXT NOT NULL,
  signed_url_minutes INTEGER NOT NULL DEFAULT 15,
  require_account_checkout BOOLEAN NOT NULL DEFAULT TRUE,
  midtrans_production BOOLEAN NOT NULL DEFAULT FALSE,
  midtrans_merchant_id TEXT NOT NULL DEFAULT '',
  channels JSONB NOT NULL DEFAULT '{"qris":true,"bca":true,"gopay":true,"card":true}'::jsonb,
  active_ai_provider TEXT,
  active_ai_model TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_providers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('anthropic', 'openai', 'compatible')),
  badge TEXT NOT NULL,
  base_url TEXT NOT NULL DEFAULT '',
  encrypted_api_key TEXT NOT NULL,
  key_hint TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS password_reset_tokens_user_idx ON password_reset_tokens(user_id);
`;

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
