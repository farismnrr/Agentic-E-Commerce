# AI Provider & Subscription Architecture

Mirrored as-is from `/home/farismnrr/Documents/Projects/agentic-ai-workspace` (`internal/modules/provider/` and `internal/modules/cliagent/`). This document serves as the blueprint for supporting both **API Key providers** (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`) and **personal AI subscriptions (Claude Pro/Max & ChatGPT/Codex Plus/Pro)** in this platform.

---

## 1. Unified Provider Kinds

All AI providers—whether API-key-based or subscription-CLI-based—are treated uniformly in Admin Settings and model selection:

| Kind | Auth Method | Default Base URL / Runtime | Notes |
| --- | --- | --- | --- |
| `anthropic` | API Key | `https://api.anthropic.com` | Fixed hosted endpoint (`ANTHROPIC_API_KEY`) |
| `openai` | API Key | `https://api.openai.com/v1` | Fixed hosted endpoint (`OPENAI_API_KEY`) |
| `compatible` | API Key | User-provided (`localhost`, `127.0.0.1`, or `::1` only) | Optional local OpenAI-compatible gateway; SSRF-guarded, no account relays |
| `plan` | Vendor CLI OAuth | `plan:claude` / `plan:chatgpt` | Uses user's own subscription via official CLI |

---

## 2. Claude Subscription (`plan:claude` via `claude` CLI)

### Auth Lifecycle
- **Sign-In**: `claude auth login --claudeai`
  - Backend spawns the CLI, parses the OAuth URL from stdout/stderr, shows it to the admin/user, and pipes the pasted authorization code back to the CLI's `stdin`.
- **Status**: `claude auth status`
- **Logout**: `claude auth logout`
- **Required Environment Flags**:
  - `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1`
  - `DISABLE_AUTOUPDATER=1`

### Model Catalog & Effort Levels
Claude Code exposes static model aliases (each tracking the latest model in its family):
- **Models**: `default` (Default), `fable` (Fable), `opus` (Opus), `sonnet` (Sonnet), `haiku` (Haiku)
- **Efforts**: `low`, `medium`, `high`, `xhigh`, `max`

### Per-Turn Invocation
```bash
claude -p \
  --output-format stream-json \
  --verbose \
  --include-partial-messages \
  --model <model> \
  --effort <effort> \
  --mcp-config '{"mcpServers":{"ecommerce":{"command":"...","args":[...]}}}' \
  --strict-mcp-config \
  [--resume <session>]
```
- **Context Window Override**: Pass via env `CLAUDE_CODE_AUTO_COMPACT_WINDOW=<tokens>`.

---

## 3. ChatGPT / Codex Subscription (`plan:chatgpt` via `codex` CLI)

### Auth Lifecycle
- **Sign-In**: `codex login --device-auth`
  - Backend parses the device auth URL and one-time code from CLI output and displays them so the user can authorize on the ChatGPT page.
- **Status**: `codex login status`
- **Logout**: `codex logout`

### Dynamic Model Discovery
- Run `codex debug models` (fallback: `codex debug models --bundled`).
- Parse JSON starting at `{"models":...}`:
  - Filter entries where `visibility == "list"` and `slug != ""`.
  - Sort ascending by `priority`.
  - Extract `slug` (ID), `display_name` (Name), `supported_reasoning_levels[].effort` (Efforts), and `context_window`.

### Per-Turn Invocation
```bash
codex exec [resume] \
  --json \
  --skip-git-repo-check \
  -m <model> \
  -c model_reasoning_effort="<effort>" \
  -c model_context_window=<tokens> \
  -c mcp_servers.ecommerce.command="..." \
  -c mcp_servers.ecommerce.args=[...] \
  [<session>] -
```

---

## 4. Security & Isolation Contract (As-Is)

1. **Zero Token Inspection / Storage for Plans**:
   - The app **never** reads, parses, or stores vendor OAuth tokens in the database.
   - Each CLI maintains its own isolated auth directory under `AI_PLAN_AUTH_DIR` (`/data/ai-plans` in Docker, persisted via named volume).
2. **Encrypted API Keys**:
   - API keys for `anthropic`, `openai`, and `compatible` are encrypted at rest using `AI_KEY_ENCRYPTION_SECRET`.
   - The UI only ever receives a masked `KeyHint` (e.g., `abc…wxyz`).
3. **Server-Mediated MCP Bridge (No Unrestricted Shell)**:
   - Subscription CLIs are invoked with strict MCP configuration (`--strict-mcp-config` for Claude, explicit `mcp_servers` for Codex) exposing **only** safe e-commerce tools:
     - `searchCatalog`
     - `getScoreDetails`
     - `compareArrangements`
     - `addToCart`
     - `getOrderStatus`
   - No unrestricted Bash/filesystem access and **never** autonomous Midtrans payment execution.

---

## 5. Model Tiers & Admin Settings

In CMS / Admin Settings (**Settings → AI Models**), admins configure three global tiers:
- **Thinking**: Complex tasks (e.g., multi-constraint repertoire planning, CMS editorial drafting).
- **Default**: Standard AI Music Concierge chat & tool-calling.
- **Fast**: Quick metadata tagging, query rewriting, or lightweight classification.

Each tier supports per-model **Effort** and **Context Window** overrides.

---

## 6. Full-Docker Hot-Reload & Embedded CLI Concept

To keep all dependencies self-contained and reproducible (no host Node/CLI setup required):
- **100% Dockerized App + Hot-Reload**:
  - The Next.js + Payload CMS app runs inside a Docker container with bind-mounted source code and isolated anonymous volumes for `node_modules` and `.next` so host edits hot-reload immediately.
- **Embedded `claude` & `codex` CLIs**:
  - `@anthropic-ai/claude-code` and `@openai/codex` are installed inside the app Docker image under `/opt/cli` and symlinked to `/usr/local/bin/claude` and `/usr/local/bin/codex` (mirroring `agentic-ai-workspace/sandbox/Dockerfile`), ensuring bind-mounts never overwrite the CLI binaries.
  - CLI OAuth sessions persist across container rebuilds via a named Docker volume (`ai_plans_data:/data/ai-plans`).
- **Container Networking**:
  - The app container joins the external `shared-network` to reach `shared-postgres:5432`, and uses Compose internal DNS for `minio:9000` and `mailpit:1025`.
