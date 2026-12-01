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

## Quick Start (Docker Production Mode)

1. **Configure environment variables**:
   ```bash
   cp .env.example .env
   ```
   Fill in PostgreSQL, MinIO/S3, Midtrans Sandbox/Prod keys, `AUTH_*` secrets, `VOYAGE_API_KEY`, Gmail SMTP (or `RESEND_API_KEY`), and `N8N_*` secrets.

2. **Build and start the stack**:
   ```bash
   docker compose up -d --build
   ```

3. **Run database migrations & seed data**:
   ```bash
   pnpm db:migrate && pnpm db:seed
   ```

4. **Import & activate the n8n workflow** (one-time):
   ```bash
   docker exec sheetmusic_n8n n8n import:workflow --input=/workflows/solstave-order-automation.json
   docker exec sheetmusic_n8n n8n update:workflow --all --active=true
   docker restart sheetmusic_n8n
   ```

5. **Open the app**:
   - Storefront: `http://localhost:3000`
   - Admin Dashboard: `http://localhost:3000/dashboard`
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
