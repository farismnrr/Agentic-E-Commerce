# Solstave — Digital Sheet Music Store

Solstave is an online storefront and CMS for buying, previewing, and downloading **printable PDF sheet music**. It includes an AI Music Assistant powered by hybrid vector search, Midtrans Snap checkout, instant signed PDF delivery, and n8n order automation.

## System Architecture

```mermaid
flowchart LR
    U[Browser / Customer & Admin] -->|HTTPS| N[Next.js 15 App Router]
    N -->|SQL + pgvector| DB[(PostgreSQL 17)]
    N -->|Signed URLs & Previews| S3[(MinIO / S3)]
    N -->|Snap & Webhooks| M[Midtrans Snap]
    N -->|Embeddings & Chat| AI[Voyage AI + Claude / Codex]
    N -->|TLS SMTP / API| Mail[Gmail SMTP / Resend]
    N -->|Order Settled Event| N8N[n8n Automation]
    N8N -->|Secret-Authenticated Summary| N
```

## Key Features

| Area | What It Does |
|---|---|
| **Catalog & PDF Viewer** | Free & paid PDF scores with Page 1 preview, progressive multi-page `pdfjs-dist` viewer for owned scores, and lazy-loaded assets |
| **Checkout & Delivery** | In-app Midtrans Snap popup, SHA-512 webhook verification, active status sync, and private S3 signed downloads |
| **AI Music Assistant** | Bounded ReAct tool-calling concierge (`search_catalog`, `get_score_details`, `compare_scores`, `propose_add_to_cart`), hybrid `pgvector` + SQL search, and OWASP LLM01/LLM06 guardrails |
| **Admin Dashboard (`/dashboard`)** | Live PostgreSQL analytics, order management, score CMS with scoped **Write with AI**, collections, coupons, and AI settings |
| **Security & Auth** | OIDC + PKCE + ES256 JWKS + `HttpOnly` cookies, password reset via Gmail SMTP/Resend, RFC 9457 errors, W3C `traceparent` logs |
| **Automation** | Self-hosted n8n workflow triggered on `order.settled` to fetch a live store KPI snapshot |

## Quick Start (Local Docker Review)

Run these commands from the repository root. You need Docker with Compose. Node.js 22 and pnpm 12 are needed only if you run the optional host-side seed script.

1. **Configure the environment.**
   ```bash
   cp .env.example .env
   ```
   Set a local `POSTGRES_PASSWORD` using URL-safe characters and update the host-side `DATABASE_URL` to match `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, and `POSTGRES_PORT`. Use `localhost` for the host URL; the app container connects to `shared-postgres:5432` on the Compose network. Keep the host-side `S3_ENDPOINT` at `http://localhost:9000` for local seeding and use matching `MINIO_ROOT_*` and `S3_*` credentials.

   Configure `AUTH_*` for login and `N8N_ENCRYPTION_KEY` / `N8N_WEBHOOK_SECRET` for automation. Use Midtrans **Sandbox** credentials for checkout, `VOYAGE_API_KEY` for embeddings, and SMTP or Resend credentials if testing email. Keep `.env` out of Git.

2. **Build and start the stack.**
   ```bash
   docker compose up -d --build
   ```
   Compose starts PostgreSQL 17 with pgvector and stores its data in a named volume. The one-shot `db-migrate` service waits for PostgreSQL, applies the initial schema only when needed, and exits before the app starts. If the schema already exists, including a database initialized with the old manual command, it skips the migration. If migration fails, the app does not start; check `docker compose logs db-migrate`.

   PostgreSQL is published only on loopback for optional host-side scripts. If port `5432` is in use, change `POSTGRES_PORT` and the matching port in `DATABASE_URL`; the internal port stays `5432`.

3. **Seed sample data only if you have the demo assets.**
   A fresh database has the schema but no seeded demo accounts or catalog. The seed script needs `/tmp/solstave-seed-pdfs/manifest.json`, its referenced PDFs and preview images, the MinIO buckets created by `minio-init`, and a valid `VOYAGE_API_KEY`. Wait for MinIO initialization before running:
   ```bash
   pnpm install --frozen-lockfile
   node --env-file=.env --import tsx scripts/seed.ts
   ```
   If you do not have the seed assets, skip this command and use the hosted demo from the submission to review the populated storefront.

4. **Import the n8n workflow.**
   ```bash
   docker compose exec n8n n8n import:workflow --input=/workflows/solstave-order-automation.json
   ```
   In the n8n UI, confirm that **Solstave Order Settled Automation** is active. The app uses the production webhook path in `N8N_WEBHOOK_URL` for `order.settled` events.

5. **Open the app.**
   - Storefront: `http://localhost:3000`
   - Admin dashboard: `http://localhost:3000/dashboard`
   - n8n UI: `http://localhost:5678`

## Development Mode (Hot Reload & Zero-Dependency Local Demo)

You can run Solstave locally in dev mode against an isolated PostgreSQL schema (`DB_SCHEMA=solstave_test`) and mock AI/embedding providers without any external API keys or touching production:

```bash
DB_SCHEMA=solstave_test pnpm db:migrate
DB_SCHEMA=solstave_test pnpm db:seed:demo
DB_SCHEMA=solstave_test AI_PROVIDER=mock EMBEDDING_PROVIDER=mock PORT=3099 pnpm dev
```

## Automated Testing & AI Agent Evaluations

```bash
pnpm test              # Unit, security (BOLA/Midtrans/CLI env), and AI agent eval suites
pnpm test:evals        # AI Concierge tool-calling & OWASP LLM06 evaluation harness
RUN_DB_INTEGRATION_TESTS=1 DB_SCHEMA=solstave_test pnpm test:integration
pnpm typecheck && pnpm lint
```

## Documentation

- [Brand & Visual Identity](docs/BRAND_IDENTITY.md)
- [Authentication Architecture](docs/AUTH_ARCHITECTURE.md)
- [AI & Hybrid Search](docs/AGENTIC_FEATURES.md)
- [AI Provider Routing](docs/AI_PROVIDER_ARCHITECTURE.md)
- [Backend & Automation Spec](docs/BACKEND_IMPLEMENTATION_SPEC.md)
