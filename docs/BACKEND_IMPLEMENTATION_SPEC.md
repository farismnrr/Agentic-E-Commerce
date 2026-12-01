# Backend & Automation Specification

Solstave follows **Clean Architecture** with strict separation between pure business rules and frameworks/SDKs.

## Layer Boundaries

```mermaid
flowchart TB
    API[app/api/* — Thin HTTP Handlers + Zod + RFC 9457] --> APP[server/application/* — Use Cases]
    APP --> DOM[server/domain/* — Entities, Guardrails, Retrieval Rules]
    INFRA[server/infrastructure/* — Postgres, S3, Midtrans, Mail, AI, n8n] --> DOM
    API --> INFRA
```

## Payment, Fulfillment & n8n Automation Flow

```mermaid
sequenceDiagram
    participant C as Customer
    participant API as Solstave API
    participant MT as Midtrans Snap
    participant DB as PostgreSQL
    participant N8N as n8n Webhook

    C->>API: POST /api/checkout
    API->>DB: Create Pending order (server-computed total)
    API->>MT: Request Snap token
    C->>MT: Confirm payment in Snap popup
    MT->>API: POST /api/midtrans/notification (SHA-512 verified)
    API->>DB: Idempotent transition Pending -> Settled + grant entitlement
    API->>N8N: POST /webhook/solstave-order-settled (X-Solstave-Webhook-Secret)
    N8N->>API: GET /api/automation/store-summary (timingSafeEqual auth)
    API-->>N8N: Live revenue, orders, entitlements & score counts
```

## Core API Surface

| Group | Endpoints | Notes |
|---|---|---|
| **Auth & OIDC** | `/api/auth/*`, `/.well-known/jwks.json`, `/.well-known/openid-configuration` | PKCE + ES256 + `HttpOnly` cookies + password reset |
| **Catalog & PDF** | `/api/scores`, `/api/scores/[id]/preview`, `/api/scores/[id]/download` | Private bucket signed download after entitlement check |
| **Orders & Pay** | `/api/checkout`, `/api/midtrans/notification`, `/api/orders/[id]/sync` | SHA-512 webhook + active Midtrans sync |
| **AI** | `/api/ai/assistant`, `/api/admin/ai/draft-score` | Guardrailed hybrid search & scoped editorial copy |
| **Admin** | `/api/admin/analytics`, `/api/admin/scores`, `/api/admin/orders`, `/api/admin/collections`, `/api/admin/coupons`, `/api/admin/settings` | RBAC `admin` only |
| **Automation** | `/api/automation/store-summary` | Protected by `N8N_WEBHOOK_SECRET` |
