# Solstave — Backend & E2E Implementation Specification (A–Z)

> **Scope**: Complete Backend, Real PDF Catalog Seeding, Security, Integrations, Frontend Wiring, and E2E Verification for **Solstave** (100% PDF-only Digital Sheet Music E-Commerce — no MIDI, no audio playback).
> **Prerequisite**: Read `AGENTS.md`, `docs/AUTH_ARCHITECTURE.md`, `docs/AI_PROVIDER_ARCHITECTURE.md`, `docs/AGENTIC_FEATURES.md`, and `.env.example` before starting.
> **Git Constraint**: **Do NOT run `git commit` or `git push`** unless explicitly instructed by the user.
> **Safety Constraint**: Never run destructive commands (`docker compose down -v`, `docker volume rm`, `DROP DATABASE`, `TRUNCATE`, `rm -rf` on data/volumes, `git reset --hard`). Never wipe `/data/ai-plans` (preserves active ChatGPT CLI login).

---

## 1. Mandatory Engineering & Security Standards

1. **Standards-First Research (`search_web`)**:
   - Before implementing any security control, database migration, storage signing, OIDC/PKCE/JWKS flow, or external SDK integration, verify current official documentation and standards (`OWASP`, `RFC`, `ISO`, library docs) via `search_web`.
2. **OWASP Strict Compliance**:
   - **OWASP Top 10 & API Security Top 10 (2023) & ASVS**:
     - **BOLA / IDOR (API1)**: Every order, entitlement, download, saved score, and profile endpoint MUST verify `userId === resource.userId` (or `admin` role).
     - **Broken Authentication (API2)**: Passwords hashed with `argon2` or `scrypt` (Node `crypto.scrypt` with per-user random salt + `timingSafeEqual`). Constant-time comparison for secrets/signatures. Short-lived access JWT + rotating refresh tokens.
     - **BOPLA (API3)**: Strict Zod request schemas rejecting unknown/privileged fields (never allow client to set `role`, `status`, `priceIdr`, or `userId`). Explicit response DTOs (never return `passwordHash` or encrypted API keys).
     - **Unrestricted Resource Consumption (API4)**: In-memory/DB rate limiting on `/api/auth/*`, `/api/subscriptions/*`, `/api/ai/*`, and `/api/checkout`. File upload size/MIME validation (PDF magic bytes `%PDF-`).
     - **BFLA (API5)**: Centralized RBAC guard (`requireAuth`, `requireAdmin`) on every `/api/admin/*` route and admin mutation.
     - **SSRF (API7)**: Strict host allow-listing (`localhost`, `127.0.0.1`, `::1` only for `compatible` AI gateways; fixed vendor URLs for Anthropic, OpenAI, Voyage AI, Midtrans).
     - **Security Misconfiguration (API8)**: Never leak stack traces, SQL errors, or secrets in responses/logs. Set security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`).
3. **Clean Architecture + SOLID (`src/server/`)**:
   - `src/server/domain/`: Pure TypeScript entities, value objects, domain error classes, and repository/gateway port interfaces (zero imports from Next.js, pg, AWS SDK, Midtrans, Nodemailer).
   - `src/server/application/`: Use cases / services depending strictly on domain port interfaces (Dependency Inversion + Single Responsibility + Interface Segregation).
   - `src/server/infrastructure/`: Concrete adapters (`postgres/`, `s3/`, `auth/`, `midtrans/`, `mail/`, `voyage/`, `ai/`).
   - `src/app/api/`: Thin HTTP transport handlers (parse + Zod validate -> call use case -> return RFC 9110 response or RFC 9457 Problem Details).
4. **RFC Contracts & Fail-Fast**:
   - **RFC 9110**: Use accurate HTTP status codes (`200`, `201`, `204`, `400`, `401`, `403`, `404`, `409`, `422`, `429`, `500`, `502`, `503`) and headers (`Cache-Control: no-store` on auth/private responses, `Location` on `201` where appropriate).
   - **RFC 9457**: All error responses MUST return `Content-Type: application/problem+json` with `{ type, title, status, detail, instance }` (plus optional `errors` field for Zod validation failures).
   - **No Silent Fallbacks (Fail-Fast)**: Never fabricate mock/default data or swallow errors silently when a service fails. Propagate real errors explicitly.

---

## 2. Environment & Docker Reload

1. Reload `sheetmusic_app` so `.env` updates (`VOYAGE_API_KEY`, `AUTH_*`, `MIDTRANS_MERCHANT_ID`) take effect inside the container while preserving the `ai_plans_data` volume:
   ```bash
   docker compose up -d app
   ```
2. Verify inside `sheetmusic_app`:
   - `VOYAGE_API_KEY` is set and Voyage AI `voyage-3.5-lite` returns `1024`-dim embeddings.
   - `codex login status` (`HOME=/data/ai-plans/codex CODEX_HOME=/data/ai-plans/codex`) exits `0`.
   - `shared-postgres` (`sheetmusic_db`) has `vector` extension active.
   - MinIO (`minio:9000`) and Mailpit (`mailpit:8025`) are healthy.

---

## 3. Remove MIDI & Audio Playback (100% PDF-Only)

Remove all MIDI upload, Web Audio synthesis, and playback UI/state across the codebase:
- `src/context/StoreContext.tsx` (or new backend-wired client state): Remove `playingScore`, `isPlaying`, `playProgress`, `togglePlayScore`, `stopAudio`, `playHarmonicPreview`, `hasAudioSync`, `midiFileName`.
- `src/components/AudioCompanionDock.tsx`: Delete file and remove import/render from `src/app/page.tsx` and `src/app/library/page.tsx`.
- `src/components/CatalogSection.tsx`, `src/components/HeroSection.tsx`, `src/components/ScoreDetailModal.tsx`: Remove Play/Pause preview buttons and "harmonic audio previews" copy.
- `src/app/scores/[id]/page.tsx`: Remove Play/Pause, Restart measure, Bar slider, Tempo (`0.75x`/`1x`/`1.25x`), Transpose, and Metronome controls. Keep Zoom (`80%–120%`), Page navigation, Back to Catalog, and Download/Purchase sidebar.
- `src/components/admin/CmsScoresView.tsx`: Remove MIDI file upload input/dropzone and `midiFileName` / `midiFileSize` state. Keep Master PDF upload + real PDF preview.
- Clean up any unused MIDI fields in types and UI copy so everything reflects **PDF Sheet Music** cleanly.

---

## 4. Real PDF Curation & Seeding from Google Drive (`gdrive:`)

1. **Source**: `gdrive:PersonalArchive/AppData/MusicProjects/` (720 PDFs available via `rclone`).
2. **Curate 16–20 Real PDFs** across 4 Collections:
   - `anime-piano` (**Anime Piano**)
   - `game-soundtracks` (**Game & Soundtracks**)
   - `guitar-acoustic` (**Guitar & Acoustic**)
   - `beginner-practice` (**Beginner & Practice**)
   - Include **5–6 Free (`priceIdr = 0`)** scores (e.g. `BEGINNER` & GuitarPro practice sheets like *Gurenge Beginner*, *Shinzou wo Sasageyo Beginner*, *Doki Doki Literature Club Main Theme Beginner*, *Arpeggio Practice*, *Fingering Practice*) and **11–14 Paid (`priceIdr = 25000..65000`)** scores (e.g. *Tokyo Ghoul - Unravel FULL*, *Yiruma - River Flows In You*, *Kenshi Yonezu - LEMON*, *Spy x Family - Kigeki FULL*, *Demon Slayer - Zankyou Zanka MEDIUM*, *Genshin Impact - Kamisato Ayato*, *Glenn Fredly - Akhir Cerita Cinta*, *Peterpan - Semua Tentang Kita*, *DAOKO x Kenshi Yonezu - Fireworks*, *86 Eighty-Six - LilaS*, etc.).
3. **PDF Processing Pipeline** (use `poppler-utils` `pdftoppm` / `pdfinfo` or `pdf-lib` inside container or host script):
   - Extract real `pages` count from each PDF.
   - Render **Page 1** of each PDF as a crisp WebP/PNG preview image (`previews/<slug>-p1.webp`) and upload to MinIO **`S3_PUBLIC_BUCKET`** (`sheetmusic-public`).
   - Upload the **full original PDF** (`scores/<slug>.pdf`) to MinIO **`S3_PRIVATE_BUCKET`** (`sheetmusic-private`).
   - Generate a `1024`-dimension embedding via **Voyage AI** (`POST https://api.voyageai.com/v1/embeddings`, `model: "voyage-3.5-lite"`, `input_type: "document"`, `output_dimension: 1024`) from `"${title} ${composer} ${instrument} ${difficulty} ${description}"` and store in `scores.embedding` (`vector(1024)`).
   - Provide an idempotent seed script (`pnpm db:seed` or `scripts/seed.ts`) so re-running does not duplicate records.

---

## 5. Database Schema & Migrations (`PostgreSQL 17 + pgvector`)

Use `pg` (parameterized SQL) + clean migration runner (`scripts/migrate.ts`, runnable via `pnpm db:migrate`) or Drizzle/SQL migrations against `DATABASE_URL` (`sheetmusic_db` on `shared-postgres`):
- Enable `CREATE EXTENSION IF NOT EXISTS vector;` and `CREATE EXTENSION IF NOT EXISTS pgcrypto;`.
- Tables:
  1. `users` (`id uuid PK`, `email text UNIQUE`, `name text`, `password_hash text`, `role text CHECK (role IN ('customer','admin'))`, `created_at`)
  2. `oauth_codes` (`code_hash text PK`, `user_id uuid FK`, `code_challenge text`, `code_challenge_method text`, `redirect_uri text`, `expires_at timestamptz`, `used_at timestamptz`)
  3. `refresh_tokens` (`id uuid PK`, `token_hash text UNIQUE`, `user_id uuid FK`, `expires_at timestamptz`, `revoked_at timestamptz`, `created_at`)
  4. `collections` (`id text PK`, `title text`, `slug text UNIQUE`, `subtitle text`, `image_key text`, `featured_on_home boolean`, `span text`, `sort_order int`, `created_at`)
  5. `scores` (`id text PK`, `catalog_no text UNIQUE`, `title text`, `composer text`, `arranger text`, `era text`, `instrument text`, `difficulty text`, `key_signature text`, `tempo_bpm int`, `pages int`, `price_idr int`, `is_free boolean`, `description text`, `edition_notes text`, `preview_image_key text`, `private_pdf_key text`, `embedding vector(1024)`, `created_at`, `updated_at`)
  6. `collection_scores` (`collection_id text FK`, `score_id text FK`, PRIMARY KEY `(collection_id, score_id)`)
  7. `orders` (`id text PK`, `user_id uuid FK`, `total_idr int`, `discount_idr int`, `coupon_code text`, `status text CHECK (status IN ('Pending','Settled','Refunded','Expired'))`, `payment_method text`, `midtrans_tx_id text`, `midtrans_snap_token text`, `midtrans_redirect_url text`, `settled_at timestamptz`, `created_at`)
  8. `order_items` (`id uuid PK`, `order_id text FK`, `score_id text FK`, `title text`, `catalog_no text`, `license_tier text`, `price_idr int`)
  9. `entitlements` (`user_id uuid FK`, `score_id text FK`, `order_id text FK`, `granted_at timestamptz`, `revoked_at timestamptz`, PRIMARY KEY `(user_id, score_id)`)
  10. `saved_scores` (`user_id uuid FK`, `score_id text FK`, `created_at`, PRIMARY KEY `(user_id, score_id)`)
  11. `coupons` (`id uuid PK`, `code text UNIQUE`, `discount_percent int`, `active boolean`, `usage_count int`, `description text`, `created_at`)
  12. `store_settings` (`id int PK DEFAULT 1`, `store_name text`, `support_email text`, `signed_url_minutes int`, `require_account_checkout boolean`, `midtrans_production boolean`, `midtrans_merchant_id text`, `channels jsonb`, `active_ai_provider text`, `active_ai_model text`, `updated_at`)
  13. `ai_providers` (`id text PK`, `name text`, `kind text`, `badge text`, `base_url text`, `encrypted_api_key text`, `key_hint text`, `enabled boolean`, `created_at`)
- Create `HNSW` or `IVFFlat` vector index (`vector_cosine_ops`) on `scores(embedding)`.
- Seed demo accounts:
  - `owner@solstave.com` (`role: 'admin'`, password e.g. `SolstaveAdmin!2026` — also support one-click demo login in dev/UI)
  - `customer@solstave.com` (`role: 'customer'`, password e.g. `SolstaveUser!2026`)

---

## 6. Authentication & Session BFF (`docs/AUTH_ARCHITECTURE.md`)

- **Standard**: Email + Password + **OIDC / OAuth 2.1 Authorization Code + PKCE (`S256`) + JWKS (`ES256`, `jose`) + `HttpOnly` Encrypted Session Cookie**. (Do NOT use Better Auth).
- **Endpoints**:
  - `GET /.well-known/jwks.json` — Public JWK derived from `AUTH_JWKS_PRIVATE_KEY` + `AUTH_JWKS_KEY_ID`.
  - `GET /.well-known/openid-configuration` — Standard OIDC discovery document.
  - `POST /api/auth/register` — Zod validated (`name`, `email`, `password`), hashes password with `scrypt`, creates `customer` user, issues PKCE-bound session cookie (`HttpOnly`, `SameSite=Lax`, `Secure` in prod).
  - `POST /api/auth/login` — Verifies email/password, executes internal PKCE `S256` code-challenge + token exchange signed with `ES256` (`jose`), verifies JWT via `createRemoteJWKSet` / local JWK, sets encrypted `HttpOnly` session cookie.
  - `POST /api/auth/demo` — Dev/demo convenience login (`customer` or `admin`) gated by `NODE_ENV !== 'production'` or explicit demo flag, issuing the exact same real `ES256` JWT + `HttpOnly` cookie.
  - `POST /api/auth/refresh` — Rotates refresh token and issues fresh session cookie.
  - `POST /api/auth/logout` — Revokes refresh token in DB and clears session cookie (`204`).
  - `GET /api/auth/me` — Returns current authenticated user DTO (`id`, `name`, `email`, `role`) or `401` RFC 9457.

---

## 7. Core E-Commerce, Storage, Midtrans, Email & AI APIs

### 7.1 Public Catalog & Score Viewer
- `GET /api/scores` — Supports `q` (hybrid keyword + Voyage AI `pgvector` cosine similarity when `q` is natural language), `instrument`, `difficulty`, `collection`, `priceType` (`all` | `free` | `paid`), `sort` (`featured` | `price-asc` | `price-desc`). Returns `previewUrl` (public MinIO URL for page 1 image).
- `GET /api/scores/[id]` — Returns score details + related scores + `isOwned` / `isSaved` for logged-in user.
- `GET /api/collections` — Returns homepage/all collections with real score counts.
- `GET /api/scores/[id]/preview` — Serves/redirects to Page 1 public preview image (or streams Page 1 PDF preview).

### 7.2 Protected Score Download Entitlement (Critical Security)
- `GET /api/scores/[id]/download`:
  - **If `score.isFree === true` (`priceIdr === 0`)**: Generate time-limited MinIO presigned `GET` URL (`ResponseContentDisposition: attachment; filename="..."`) or stream PDF directly without requiring payment.
  - **If `score.isFree === false`**:
    1. `requireAuth` (`401` if guest).
    2. Query `entitlements` where `user_id = session.userId AND score_id = id AND revoked_at IS NULL` (or `role === 'admin'`).
    3. Return `403 Forbidden` (RFC 9457) if not entitled.
    4. Generate time-limited S3 presigned URL (`signedUrlMinutes` from `store_settings`, default 15 min) from `S3_PRIVATE_BUCKET` (`sheetmusic-private`).

### 7.3 Customer Library & Bookmarks
- `GET /api/library` (`requireAuth`) — Returns owned scores (`entitlements`), saved scores (`saved_scores`), and user's own orders (`orders` + `order_items`).
- `POST /api/library/saved/[scoreId]` & `DELETE /api/library/saved/[scoreId]` (`requireAuth`) — Save/unsave bookmark.

### 7.4 Midtrans Snap Checkout, Webhook & Mailpit Email
- `POST /api/checkout` (`requireAuth` — guests blocked with `401`, `customer`/`admin` allowed):
  - Zod-validated `{ items: [{ scoreId, licenseTier }], couponCode? }`.
  - Computes all prices **strictly server-side** from DB `scores.price_idr` + `LICENSE_MULTIPLIERS` + `coupons` (never trust client prices).
  - If all items are free (`totalIdr === 0`), immediately creates `Settled` order + grants `entitlements` + sends email via Mailpit, returning `{ orderId, status: "Settled", snapToken: null }`.
  - If `totalIdr > 0`, creates `Pending` order in PostgreSQL, calls **Midtrans Snap Sandbox API** (`https://app.sandbox.midtrans.com/snap/v1/transactions` with Basic Auth `MIDTRANS_SERVER_KEY`), stores `snapToken` & `redirectUrl`, and returns `{ orderId, status: "Pending", snapToken, redirectUrl }`.
- `POST /api/midtrans/notification`:
  - Verifies `signature_key` using `SHA512(order_id + status_code + gross_amount + MIDTRANS_SERVER_KEY)` with constant-time comparison (`401`/`403` on mismatch).
  - Enforces **idempotent** order state transitions inside a DB transaction (`SELECT ... FOR UPDATE`):
    - `settlement` / `capture` (`accept`): sets `orders.status = 'Settled'`, inserts `entitlements` (`ON CONFLICT DO NOTHING`), increments coupon usage, and sends order receipt + download link email via **SMTP (`mailpit:1025`)** using `nodemailer`.
    - `expire` / `cancel` / `deny`: marks `Expired`.
    - `refund` / `partial_refund`: marks `Refunded` and sets `entitlements.revoked_at = NOW()`.

### 7.5 Admin Backoffice APIs (`requireAdmin`)
- `GET /api/admin/analytics` — Real DB aggregates (gross revenue, settled orders, downloads/entitlements, average order value, monthly chart series, top scores).
- `GET /api/admin/orders`, `PATCH /api/admin/orders/[id]` — List/filter orders; admin actions (`Settled` -> grant entitlements + send email; `Refunded` -> revoke entitlements; `Expired`; resend download email via Mailpit).
- `GET /api/admin/customers` — Aggregated customer order counts & spend.
- `GET /api/admin/coupons`, `POST /api/admin/coupons`, `PATCH /api/admin/coupons/[id]`, `DELETE /api/admin/coupons/[id]`.
- `POST /api/admin/scores`, `PATCH /api/admin/scores/[id]`, `DELETE /api/admin/scores/[id]` — Supports `multipart/form-data` PDF upload (validates `%PDF-` magic bytes, extracts page count, renders Page 1 preview to `sheetmusic-public`, uploads master PDF to `sheetmusic-private`, computes Voyage AI `vector(1024)` embedding).
- `POST /api/admin/collections`, `PATCH /api/admin/collections/[id]`, `DELETE /api/admin/collections/[id]` — Full CRUD + `collection_scores` sync + cover image upload to `sheetmusic-public`.
- `GET /api/admin/settings`, `PATCH /api/admin/settings` — Persists store settings, active AI provider, and active AI model (`reasoning effort: auto`).
- `GET /api/admin/ai/providers`, `POST /api/admin/ai/providers`, `PATCH /api/admin/ai/providers/[id]`, `DELETE /api/admin/ai/providers/[id]` — Encrypts API keys at rest with AES-256-GCM using `AI_KEY_ENCRYPTION_SECRET`; enforces single active provider (`enabled = true` on at most 1 provider); SSRF allow-list on `compatible` `baseUrl`.

### 7.6 Live AI Music Assistant & Admin "Write with AI"
- `POST /api/ai/assistant` (Customer Music Assistant, rate-limited):
  - Runs hybrid `pgvector` (Voyage AI) + SQL catalog search to gather grounded candidate scores.
  - Uses the **currently active AI provider & model** from `ai_providers` + `store_settings` (for signed-in ChatGPT/Codex CLI: `codex exec` with `CODEX_HOME=/data/ai-plans/codex`, `--model <active_model>`, `auto` reasoning effort; for Claude CLI: `claude -p`; for API key providers: official Anthropic/OpenAI REST API).
  - Guardrail: Returns grounded `reply`, `traces`, and `matchedScores` (strictly read-only recommendations / add-to-cart suggestion; **never** executes payments).
- `POST /api/admin/ai/draft-score` (`requireAdmin`) — Powers "Write with AI" in `CmsScoresView` using the active provider/model to generate clean English score description & notes.

---

## 8. Frontend Integration

- Replace mock-only state in `StoreContext.tsx` (or split into clean client hooks/context) with real `fetch` calls to the backend APIs above:
  - Storefront `/`: real `scores` (with real Page 1 preview images from MinIO/proxy), real `collections`, real Free vs Paid badges (`Free` badge when `isFree === true` / `priceIdr === 0`), real Voyage AI + `pgvector` search, real Cart & Midtrans Snap / Free checkout, real Music Assistant drawer.
  - Score Viewer `/scores/[id]`: real PDF page preview (Page 1+ preview / full PDF download for Free or Owned scores; lock overlay + Add to Cart for Paid unowned scores).
  - `/login` & `/register`: real `POST /api/auth/login`, `POST /api/auth/register`, and Demo quick-login buttons calling `POST /api/auth/demo`.
  - `/library`: real `GET /api/library` + real signed PDF download links + real bookmarks.
  - `/dashboard`: real admin session check, real Analytics, Orders (with real Mailpit resend & entitlement grant/revoke), Customers, Promotions, Scores (with real PDF upload), Collections, and Settings (persisting `active_ai_provider`, `active_ai_model`, `store_settings`, and API key providers in PostgreSQL).
- Keep the exact visual design: `shadcn/ui`, `Instrument Sans`, English (`en`) copy, zero AI slop.

---

## 9. Mandatory Verification Gates (All Must Pass)

1. `docker exec sheetmusic_app pnpm audit --audit-level=low` → **0 vulnerabilities**.
2. `docker exec sheetmusic_app pnpm typecheck` → **0 errors**.
3. `docker exec sheetmusic_app pnpm lint` (`--max-warnings=0`) → **0 errors, 0 warnings**.
4. `docker exec sheetmusic_app npx -y react-doctor@latest --verbose --no-telemetry` → **0 errors**.
5. `docker exec -e NODE_ENV=production sheetmusic_app pnpm build` → **clean build**.
6. **Automated E2E Test Suite** (script/Vitest/Playwright API tests against running server):
   - Auth OIDC+PKCE+JWKS (`/.well-known/jwks.json`, register, login, refresh, logout, `HttpOnly` cookie, RBAC `401`/`403` checks, BOLA ownership checks).
   - Free PDF download succeeds without payment; Paid PDF download returns `403` before payment.
   - Midtrans Snap Sandbox checkout creates `Pending` order -> simulated signed `POST /api/midtrans/notification` (`SHA512`) transitions order to `Settled` idempotently (duplicate webhook does not double-process) -> grants entitlement -> Paid PDF signed URL download returns `200` (`application/pdf`) -> Mailpit API (`http://mailpit:8025/api/v1/messages`) confirms receipt email delivered.
   - Refund webhook revokes entitlement and blocks subsequent PDF download (`403`).
   - Voyage AI + `pgvector` hybrid semantic search returns ranked real scores.
   - Live AI Assistant (`POST /api/ai/assistant`) responds using the active ChatGPT/Codex subscription.
   - Admin Score PDF upload + Collection CRUD + Settings persistence.
   - All error responses verified as **RFC 9457** (`application/problem+json`).
7. **Playwright Visual & Responsive Check**:
   - Desktop (`1536×695`) and Mobile (`390×844`) across `/`, `/scores/[id]`, `/library`, `/login`, `/dashboard` → **0 runtime errors**, **0 horizontal overflow**, and inspect screenshots via `read_file`.
8. Restart `sheetmusic_app` cleanly after `pnpm build` so `next dev` serves cleanly on port `3000`.
