\set ON_ERROR_STOP on

BEGIN;
SET LOCAL search_path = public;
-- Serialize two local Compose bootstraps targeting the same database.
SELECT pg_advisory_xact_lock(1775342, 1);

-- Recognize databases initialized by the previous manual migration, too.
SELECT (
  NOT EXISTS (
    SELECT 1
    FROM unnest(ARRAY[
      'users',
      'oauth_codes',
      'refresh_tokens',
      'collections',
      'scores',
      'scores_embedding_hnsw_idx',
      'collection_scores',
      'orders',
      'orders_user_id_idx',
      'order_items',
      'entitlements',
      'saved_scores',
      'coupons',
      'store_settings',
      'ai_providers',
      'password_reset_tokens',
      'password_reset_tokens_user_idx'
    ]::text[]) AS required(name)
    WHERE to_regclass('public.' || quote_ident(required.name)) IS NULL
  )
  AND (2 = (
    SELECT count(*) FROM pg_extension WHERE extname IN ('vector', 'pgcrypto')
  ))
) AS solstave_schema_present
\gset

\if :solstave_schema_present
  \echo Solstave schema already exists; skipping initial migration.
\else
  \echo Applying Solstave initial schema.
  \ir 001-initial.sql
\endif

COMMIT;
