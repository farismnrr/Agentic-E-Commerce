# AI Features & Guardrails

Solstave includes two AI workflows: the customer **Music Assistant** and the admin **Write with AI** editorial helper.

## 1. Music Assistant (Multi-Turn Hybrid Search + Guardrails)

```mermaid
flowchart TD
    Q[User Message + Last 6 Turns] --> G1{Input Guardrail}
    G1 -->|Injection or Off-Topic| R1[Polite Scope Refusal]
    G1 -->|Music / Store Query| F[Extract Catalog Facets & Carry Over History]
    F --> V[Embed Contextualized Query via Voyage AI]
    V --> DB[(PostgreSQL WHERE Facets + pgvector <=>)]
    DB --> R[Entity Match + Cosine Cutoff >= 0.25/0.35]
    R --> LLM[Scoped Prompt with XML Delimiters]
    LLM --> G2{Output Guardrail}
    G2 -->|Secret Leak or OFF_TOPIC| R2[Scrubbed Refusal]
    G2 -->|Clean Reply| OUT[Reply + Matched Score Cards + Optional Cart Action]
```

### Why It Stays Accurate
- **Catalog Filters in SQL**: `Solo Piano`, `Classical Guitar`, `Jazz Piano`, `Beginner`–`Concert`, `Free`/`Paid`, and `maxPriceIdr` filter rows directly in PostgreSQL before vector ranking.
- **Multi-Turn Carry-Over**: Follow-ups like `"beginner"` → `"piano"` keep `difficulty = Beginner` and add `instrument = piano`.
- **No Forced Padding**: If only 1 score matches (or 0 for `"Minecraft"`), Solstave returns only what actually matches—never unrelated filler.
- **No Infra Leakage**: Chat badges show clean user summaries (e.g. `Found 1 matching score`), hiding model IDs and vector engine names.

## 2. Admin "Write with AI" (Scoped Editorial Copy)

- **Trigger**: Only enabled in `/dashboard` → **Scores** after the admin manually enters **Score Title** and **Composer**.
- **Strict Scope**: Generates **only** `Storefront Description` and `Critical Edition Commentary` grounded in the form's `<score_metadata>`.
- **Zero Overwrites**: Never modifies Title, Composer, Arranger, Key, BPM, Pages, or Price, and includes a 1-click **Undo AI draft** button.
