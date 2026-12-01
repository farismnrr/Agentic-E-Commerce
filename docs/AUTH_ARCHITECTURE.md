# Authentication Architecture

Solstave uses an **OIDC + PKCE + ES256 JWKS + `HttpOnly` Cookie** BFF (Backend-for-Frontend) flow. No JWTs or secrets are ever stored in `localStorage`.

## Login & Session Flow

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as Next.js BFF (/api/auth/*)
    participant DB as PostgreSQL

    B->>A: POST /api/auth/login (email + password)
    A->>DB: Verify Argon2/scrypt password & issue PKCE S256 code
    A->>DB: Exchange code for ES256 access token + rotating refresh token
    A-->>B: Set HttpOnly, SameSite=Lax cookies (solstave_access, solstave_refresh)
    B->>A: GET /api/auth/me or protected API
    A->>A: Verify ES256 JWT (issuer, audience)
    A-->>B: User profile / authorized data
```

## Password Reset Flow

```mermaid
sequenceDiagram
    participant U as User
    participant API as /api/auth/forgot-password
    participant M as Gmail SMTP / Resend
    participant R as /api/auth/reset-password

    U->>API: Submit email
    API->>M: Send reset link (https://solstave.farismunir.my.id/reset-password?token=...)
    U->>R: Submit new password + token
    R->>R: Hash token, update password, revoke all refresh tokens
```

## Roles

| Role | Access |
|---|---|
| `guest` | Browse catalog, preview Page 1, manage local cart, ask Music Assistant |
| `customer` | Checkout with Midtrans Snap, access `/library`, download owned PDFs, change password |
| `admin` | Full `/dashboard` access (Analytics, Orders, Score CMS, Collections, Coupons, AI Settings) |
