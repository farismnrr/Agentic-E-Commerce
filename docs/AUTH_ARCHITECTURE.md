# Authentication & Role Architecture — Solstave

## 1. Standards-Based Auth Flow (NOT Better Auth)
Solstave uses an explicit **Backend-for-Frontend (BFF)** authentication architecture built on standard **OIDC / OAuth 2.1 + PKCE + JWKS + HttpOnly Cookies** (using `jose` in Next.js App Router).

- **Authentication Method**: Email + Password (issued via OIDC / OAuth 2.1 Authorization Code Flow with **PKCE `S256`**).
- **Cryptographic Verification (JWKS)**:
  - Tokens are signed with asymmetric keys (`RS256` / `ES256`) and verified server-side against `/.well-known/jwks.json` using `jose` (`createRemoteJWKSet` + `jwtVerify`).
- **Session Storage (`HttpOnly` Cookies)**:
  - Access, Refresh, and ID tokens **never** touch `localStorage`, `sessionStorage`, or client-side JavaScript.
  - The browser only receives an encrypted, `HttpOnly`, `Secure` (in production), `SameSite=Lax` session cookie managed by Next.js Route Handlers / Server Actions.

## 2. Single-Vendor Role Model (MuseScore-Style Storefront)
Solstave is a **single-vendor** digital sheet music store (one store owner sells curated editions; no third-party seller marketplace):

| Role | Capabilities |
| --- | --- |
| `guest` | Browse catalogue, listen to audio previews, view watermarked score samples, add/remove items in Cart. **Cannot checkout**—redirected to Register / Sign In when proceeding to Midtrans Snap. |
| `customer` | Full checkout via Midtrans Snap, access `/library` (owned PDF downloads via signed URLs, saved bookmarks, order history). |
| `admin` | Store Owner. Full access to `/dashboard` (Revenue & Download Analytics, Score CMS CRUD, Orders management, AI Models & Subscription CLI settings). |
