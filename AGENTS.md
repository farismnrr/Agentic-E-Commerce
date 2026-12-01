# Repository Rules & Engineering Guidelines — Solstave (Sheet Music E-Commerce)

## 1. Project Overview
This repository houses **Solstave**, a **Digital Sheet Music E-Commerce & CMS** platform (see `docs/BRAND_IDENTITY.md`):
- Buying and selling digital musical scores (PDF scores, watermarked preview pages, audio/MIDI previews).
- Rich musical metadata managed via CMS: composer, arranger, instrument, difficulty level, genre, key signature, licensing tiers, and instant digital delivery after payment verification.

## 2. Approved Stack & Infrastructure
- **Framework & CMS**: Next.js (App Router, TypeScript strict) + Payload CMS 3
- **Runtime & Dev Environment**: Full-Docker development with hot-reload (bind-mounted source, isolated `node_modules`/`.next` volumes, `shared-network` to `shared-postgres:5432`), with `@anthropic-ai/claude-code` and `@openai/codex` installed inside the container (`/opt/cli`) and auth persisted via `/data/ai-plans` volume.
- **Database**: PostgreSQL 17 with `pgvector` on `shared-postgres` (`localhost:5432`, database `sheetmusic_db`)
- **Agentic AI Features**: Documented in `docs/AGENTIC_FEATURES.md` (AI Music Concierge, `pgvector` hybrid semantic search, CMS AI Sidekick) and `docs/AI_PROVIDER_ARCHITECTURE.md` (API key providers + Claude/Codex subscription CLIs). Guardrail: AI agents must never execute payments or finalize checkout without explicit user confirmation on Midtrans Snap.
- **Object Storage**: S3-compatible via `@payloadcms/storage-s3` (MinIO in development, Cloudflare R2 or AWS S3 in production)
- **Payment Gateway**: Midtrans Snap (Sandbox in development, Production in live environment)
- **Authentication & Email**: Email + Password with **OIDC + PKCE + JWKS + `HttpOnly` Cookie** BFF flow (see `docs/AUTH_ARCHITECTURE.md`; **do NOT use Better Auth**). Single-vendor roles: `guest` (cart only), `customer` (checkout, `/library`), `admin` (store owner `/dashboard`). Email via Mailpit (dev SMTP `localhost:1025`) / Resend (prod).
- **Synthetic Asset Generation**: Remote Marimo notebook (Molab) running FLUX 3 (`MARIMO_URL` and `MARIMO_TOKEN` in `.env`, accessed via `marimo-pair` skill `execute-code.sh`) — always generate UI visual assets via Molab.

## 3. Domain Security Rules (Sheet Music E-Commerce)
1. **Private vs Public Storage Buckets**:
   - Full paid PDF scores **MUST** be stored in `S3_PRIVATE_BUCKET` (`sheetmusic-private` in dev) and served **ONLY** via time-limited signed URLs after verifying the authenticated user's paid order entitlement.
   - Public cover art, watermarked preview pages, and audio/MIDI preview snippets belong in `S3_PUBLIC_BUCKET` (`sheetmusic-public` in dev).
2. **Midtrans Payment & Webhook Security**:
   - **Never** expose `MIDTRANS_SERVER_KEY` in `NEXT_PUBLIC_*` variables or client-side bundles.
   - **Always** verify incoming Midtrans webhook `signature_key` using `SHA512(order_id + status_code + gross_amount + server_key)`.
   - Enforce idempotency on order status transitions so duplicate webhook deliveries cannot double-fulfill or corrupt order state.
3. **No Hardcoded Secrets**:
   - All credentials, API keys, and tokens (`MARIMO_URL`, `MARIMO_TOKEN`, `MIDTRANS_*`, `PAYLOAD_SECRET`, `S3_*`, `RESEND_API_KEY`) **MUST** be read from `.env` and never committed to git.

## 4. Backend Engineering, Security & Standards
1. **Strict OWASP Security Compliance**:
   - Every backend endpoint, auth flow, storage access, and external call **MUST** strictly comply with **OWASP Top 10**, **OWASP API Security Top 10 (2023)** (BOLA, Broken Authentication, BOPLA, Unrestricted Resource Consumption, BFLA, SSRF, Security Misconfiguration), and **OWASP ASVS**.
   - Enforce strict server-side schema validation (e.g., Zod), parameterized queries, least-privilege RBAC and ownership checks on every object access, rate limiting on sensitive endpoints, SSRF host allow-listing, and zero stack-trace or secret leakage in responses or logs.
2. **Clean Architecture + SOLID Principles (Backend)**:
   - Organize backend modules with strict Clean Architecture boundaries:
     - `domain/` — pure entities, value objects, domain errors, and port interfaces (zero framework/SDK imports)
     - `application/` — use cases and orchestration depending only on domain ports
     - `infrastructure/` — concrete adapters (PostgreSQL/Payload CMS, S3/MinIO, Midtrans, Voyage AI, SMTP/Resend, CLI/AI providers)
     - `app/api/` — thin HTTP transport handlers delegating to use cases
   - Adhere strictly to **SOLID** (Single Responsibility, Open/Closed, Liskov Substitution, Interface Segregation, Dependency Inversion).
3. **RFC-Compliant HTTP Request/Response & Error Contracts**:
   - Follow **RFC 9110** (HTTP Semantics) for all HTTP methods, headers, and status codes (`200`, `201`, `204`, `400`, `401`, `403`, `404`, `409`, `422`, `429`, `500`, `502`, `503`).
   - Return **RFC 9457** (`application/problem+json`) Problem Details (`type`, `title`, `status`, `detail`, `instance`) for all API error responses.
   - **No Silent Fallbacks (Fail-Fast)**: Never fabricate default/fallback values or swallow errors silently; return results as-is and propagate real errors explicitly.
4. **Standards-First Research Before Implementation**:
   - Before implementing any backend feature, security control, or protocol integration, always research current best practices and authoritative standards (**OWASP**, **RFC**, **ISO**, and official library/framework documentation) via `search_web` first.

## 5. Operating & Workflow Rules
1. **Strict Scope Confinement**:
   - Execute only what is requested. Do not make unprompted architectural detours or unrelated edits.
   - When requirements or design choices are ambiguous, ask the user using structured question tools rather than guessing.
   - On blockers (failing builds, missing credentials, unreachable services), stop immediately and report the exact error and preserved workspace state.
2. **Ban on Destructive Commands**:
   - Never run state-wiping commands (`docker compose down -v`, `docker volume rm`, `DROP DATABASE`, `TRUNCATE TABLE`, `rm -rf` on data directories, `git reset --hard`, `git clean -fdx`) without explicit user approval.
3. **Intentional UI, shadcn/ui First & English Default**:
   - **shadcn/ui First**: Always prioritize official **shadcn/ui** components (`src/components/ui/`) and **Lucide** icons (`lucide-react`). Never hand-roll standard UI primitives (buttons, inputs, dialogs, sheets, selects, tables, tabs, switches, badges, cards, sliders, separators, scroll areas); install missing ones via `pnpm dlx shadcn@latest add <component>`.
   - **Default Language (`en`)**: All UI copy, labels, empty states, notifications, and AI Concierge responses MUST default to **English (`en`)**—never Indonesian.
   - **Single-Font Typography (`Instrument Sans`)**: Use strictly **one font family (`Instrument Sans`)** across the entire application. Do NOT mix serif, sans, or monospace font pairings; establish hierarchy through font size, weight (`400`–`700`), letter-spacing, and `tabular-nums`.
   - **Playwright Visual & Responsive Verification**: After UI changes, always run Playwright to capture and inspect both desktop (`1536×695`) and mobile (`390×844`) renders, verifying zero unwanted overflow and clean responsive layout.
   - Follow a modern, uncluttered editorial music-store aesthetic (no AI slop: no eyebrow pills above headings, no card-around-everything borders, no `Sparkles` icon clichés).
