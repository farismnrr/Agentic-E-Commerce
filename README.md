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
| **AI Music Assistant** | Multi-turn hybrid search (`pgvector` + SQL catalog facets), OWASP LLM Top 10 guardrails, and natural-language cart actions |
| **Admin Dashboard (`/dashboard`)** | Live PostgreSQL analytics, order management, score CMS with scoped **Write with AI**, collections, coupons, and AI settings |
| **Security & Auth** | OIDC + PKCE + ES256 JWKS + `HttpOnly` cookies, password reset via Gmail SMTP/Resend, RFC 9457 errors, W3C `traceparent` logs |
| **Automation** | Self-hosted n8n workflow triggered on `order.settled` to fetch a live store KPI snapshot |

## Quick Start (Local Docker Review)

Run these commands from the repository root. You need Docker with Compose, plus Node.js 22 and pnpm 12 for the host-side database scripts.

1. **Configure the environment.**
   ```bash
   cp .env.example .env
   ```
   Set a local `POSTGRES_PASSWORD` and update the host-side `DATABASE_URL` to match `POSTGRES_USER`, `POSTGRES_PASSWORD`, and `POSTGRES_DB`. Use `localhost` for the host URL; Compose configures the app container to use `shared-postgres:5432`. Keep the host-side `S3_ENDPOINT` at `http://localhost:9000` for local seeding and use matching `MINIO_ROOT_*` and `S3_*` credentials.

   Configure `AUTH_*` for login and `N8N_ENCRYPTION_KEY` / `N8N_WEBHOOK_SECRET` for automation. Use Midtrans **Sandbox** credentials for checkout, `VOYAGE_API_KEY` for embeddings, and SMTP or Resend credentials if testing email. Keep `.env` out of Git.

2. **Start PostgreSQL 17 with pgvector.**
   Compose does not provision PostgreSQL. If `shared-postgres` already resolves on `shared-network`, reuse it with a dedicated review database and role. On a clean machine, the following example uses the default database and user from `.env.example`. Enter the same password as in `.env`.
   ```bash
   docker network inspect shared-network >/dev/null 2>&1 || docker network create shared-network
   read -rsp 'Local PostgreSQL password: ' POSTGRES_PASSWORD; echo
   export POSTGRES_PASSWORD
   docker run -d --name shared-postgres --network shared-network \
     -p 127.0.0.1:5432:5432 -e POSTGRES_USER=sheetmusic \
     -e POSTGRES_DB=sheetmusic_db -e POSTGRES_PASSWORD pgvector/pgvector:pg17
   unset POSTGRES_PASSWORD
   docker exec shared-postgres pg_isready -h 127.0.0.1 -U sheetmusic -d sheetmusic_db
   ```
   Wait for `pg_isready` to report that PostgreSQL is accepting connections. If host port `5432` is taken, publish a different host port and update `DATABASE_URL`; the container port stays `5432`.

3. **Apply the schema and start the stack.**
   ```bash
   pnpm install --frozen-lockfile
   node --env-file=.env --import tsx scripts/migrate.ts
   docker compose up -d --build
   ```
   The migration enables `vector` and `pgcrypto`. If you reuse a managed database, make sure the extensions are available and the migration role is allowed to create them, or have the database administrator enable them first.

4. **Seed sample data only if you have the demo assets.**
   A fresh database has the schema but no seeded demo accounts or catalog. The seed script needs `/tmp/solstave-seed-pdfs/manifest.json`, its referenced PDFs and preview images, the MinIO buckets created by `minio-init`, and a valid `VOYAGE_API_KEY`. Wait for MinIO initialization before running:
   ```bash
   node --env-file=.env --import tsx scripts/seed.ts
   ```
   If you do not have the seed assets, skip this command and use the hosted demo from the submission to review the populated storefront.

5. **Import the n8n workflow.**
   ```bash
   docker compose exec n8n n8n import:workflow --input=/workflows/solstave-order-automation.json
   ```
   In the n8n UI, confirm that **Solstave Order Settled Automation** is active. The app uses the production webhook path in `N8N_WEBHOOK_URL` for `order.settled` events.

6. **Open the app.**
   - Storefront: `http://localhost:3000`
   - Admin dashboard: `http://localhost:3000/dashboard`
   - n8n UI: `http://localhost:5678`

## Development Mode (Hot Reload)

Use [Dockerfile.dev](file:///home/farismnrr/Documents/Projects/Agentic-E-Commerce/Dockerfile.dev) if you want `next dev` hot reload, or run checks locally:

```bash
pnpm typecheck && pnpm lint --max-warnings=0
```

## Documentation

- [Brand & Visual Identity](docs/BRAND_IDENTITY.md)
- [Authentication Architecture](docs/AUTH_ARCHITECTURE.md)
- [AI & Hybrid Search](docs/AGENTIC_FEATURES.md)
- [AI Provider Routing](docs/AI_PROVIDER_ARCHITECTURE.md)
- [Backend & Automation Spec](docs/BACKEND_IMPLEMENTATION_SPEC.md)
