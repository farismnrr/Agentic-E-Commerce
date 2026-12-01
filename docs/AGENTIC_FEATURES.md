# Agentic & AI Features Roadmap — Sheet Music E-Commerce

This document captures researched Agentic E-Commerce and Digital Sheet Music AI features to be built in upcoming phases.

## 1. Core Agentic Storefront Features (Phase 1 / MVP)

### 1.1 Agentic Shopping Assistant (AI Music Concierge)
- **Tool-Calling Assistant**: Natural-language chat interface equipped with live backend tools:
  - `searchCatalog` (hybrid semantic + structured musical filters)
  - `getScoreDetails` (instrumentation, key signature, difficulty, page count, licensing tiers)
  - `compareArrangements` (e.g., solo piano vs. four-hand duet vs. simplified beginner edition)
  - `addToCart` / `removeFromCart`
  - `getOrderStatus` (authenticated user orders only)
- **Payment Guardrail**: The agent can prepare and update the shopping cart, but **must never** execute payments or finalize checkout autonomously without explicit user confirmation on Midtrans Snap.

### 1.2 Hybrid Agentic & Semantic Search (`pgvector` + SQL Filters)
- Combines PostgreSQL `pgvector` embeddings with strict SQL metadata filtering.
- Supports multi-constraint natural language queries across mood, occasion, instrument, difficulty level, key signature, and price range (e.g., *"intermediate melancholy solo piano in minor key under Rp75.000"*).

### 1.3 Repertoire & Pedagogical Recommendations
- Content-based and music-theory-aware recommendations:
  - Next difficulty progression (e.g., after mastering a specific étude or invention).
  - Complementary recital pieces and same-ensemble/instrument pairings.

### 1.4 Order & Licensing Support Agent
- Authenticated read-only lookup for order status, Midtrans payment status, time-limited signed PDF download links (`S3_PRIVATE_BUCKET`), and licensing tier guidance (personal practice vs. performance/commercial rights).

---

## 2. CMS / Admin Agentic Features

### 2.1 CMS AI Sidekick
- Auto-draft rich editorial score descriptions and program notes inside Payload CMS.
- Suggest musical metadata tags (mood, occasion, difficulty, SEO keywords).
- Automatically generate and update `pgvector` embeddings when a score is published or updated.

### 2.2 Synthetic Asset Generation (Marimo + Flux 3)
- Generate editorial cover art, composer portraits, and promotional banners during catalog seeding via the remote Marimo Flux 3 notebook (`MARIMO_URL`, `MARIMO_TOKEN`).

---

## 3. Agent-Ready Commerce & Future Enhancements (Phase 2 / Optional)

### 3.1 Machine-Readable Catalog (External Agent-Ready SEO)
- Structured JSON-LD (`MusicComposition` / `Product` schemas) and clean catalog endpoints so external AI shopping assistants can accurately parse instrumentation, pricing, and licensing availability.

### 3.2 Interactive Score & Practice AI (Future)
- MusicXML-based dynamic key transposition, clef adaptation, and tempo/loop playback preview.

---

## Infrastructure & Configuration Notes
- **Vector Database**: `pgvector` extension on PostgreSQL 17 (already enabled on `shared-postgres` in database `sheetmusic_db`).
- **AI Providers & Subscriptions**: Supports Claude & Codex subscription CLIs (`plan:claude`, `plan:chatgpt` embedded inside Docker) as well as `ANTHROPIC_API_KEY` / `OPENAI_API_KEY`. See [AI_PROVIDER_ARCHITECTURE.md](./AI_PROVIDER_ARCHITECTURE.md) for the exact architecture.
