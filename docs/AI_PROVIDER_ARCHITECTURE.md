# AI Provider Architecture

Solstave supports both **API-key providers** (configured in `/dashboard` → **Settings**) and **subscription CLIs** (`Claude Code` and `OpenAI Codex`), with no hardcoded keys in git.

## Provider Routing

```mermaid
flowchart LR
    REQ[AI Request] --> RUN[runner.ts]
    RUN -->|Active: Subscription CLI| CLI[claude / codex CLI]
    CLI -->|Persisted Auth Volume| VOL[(/data/ai-plans)]
    RUN -->|Active: API Provider| DB[(ai_providers Table)]
    DB -->|Decrypt AES-256-GCM| EXT[OpenAI / Anthropic / Gemini / Local OpenAI-Compatible]
```

## Security Controls

- **Encrypted Keys**: API keys saved in Settings are encrypted at rest using `AES-256-GCM` (`AI_KEY_ENCRYPTION_SECRET`) and never returned in plaintext to the browser.
- **SSRF Protection**: Custom base URLs are validated; local gateways are restricted to `localhost` / `127.0.0.1` / `::1`.
- **Safe Subprocess Execution**: CLI runners spawn with `stdio: ["ignore", "pipe", "pipe"]` and strict timeouts so child processes never hang waiting on stdin.
- **Admin-Only Configuration**: All `/api/admin/ai/*` and `/api/subscriptions/*` endpoints enforce `requireAdmin()`.
