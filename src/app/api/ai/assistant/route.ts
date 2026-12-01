import { NextResponse } from "next/server";
import { z } from "zod";
import { listScores } from "@/server/infrastructure/postgres/repositories";
import { embedTexts, toPgVectorLiteral } from "@/server/infrastructure/voyage/embeddings";
import { runActiveAiPrompt } from "@/server/infrastructure/ai/runner";
import { enforceRateLimit, handleApiError, parseJsonBody } from "@/server/infrastructure/http/rfc9457";
import {
  buildGuardedAssistantPrompts,
  evaluateAssistantInput,
  validateAssistantOutput,
} from "@/server/domain/ai/guardrails";
import {
  filterAndRankCandidates,
  resolveConversationalFacets,
} from "@/server/domain/ai/catalog-retrieval";
import { extractTraceFromRequest, logWarn } from "@/server/infrastructure/observability/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const assistantSchema = z
  .object({
    message: z.string().trim().min(1).max(600),
    history: z
      .array(
        z.object({
          role: z.enum(["user", "assistant"]),
          text: z.string().trim().min(1).max(1000),
        })
      )
      .max(10)
      .optional(),
  })
  .strict();

export async function POST(req: Request) {
  try {
    enforceRateLimit(req, "ai:assistant", 20, 60_000);
    const body = await parseJsonBody(req, (data) => assistantSchema.parse(data));
    const q = body.message;
    const trace = extractTraceFromRequest(req);

    // 0. Pre-model deterministic input guardrail (prompt injection & off-topic block)
    const inputCheck = evaluateAssistantInput(q);
    if (!inputCheck.allowed) {
      logWarn({
        trace,
        category: "SECURITY_AUDIT",
        action: "ai.assistant.guardrail_blocked",
        message: `Blocked assistant query (${inputCheck.reason})`,
        http: { method: "POST", path: "/api/ai/assistant", statusCode: 200 },
      });
      return NextResponse.json({
        reply: inputCheck.refusal,
        traces: [],
        matchedScores: [],
        autoAddScoreId: null,
      });
    }

    // 1. Grounded hybrid retrieval (multi-turn facet carry-over + named entity + Voyage pgvector)
    const { facets, searchText } = resolveConversationalFacets(q, body.history);
    const [vec] = await embedTexts([searchText], "query");
    const vectorLiteral = toPgVectorLiteral(vec);

    const candidates = await listScores({
      queryVectorLiteral: vectorLiteral,
      instrument: facets.exactInstrument ?? undefined,
      instrumentLike: !facets.exactInstrument && facets.instrument ? facets.instrument : undefined,
      difficulty: facets.difficulty ?? undefined,
      priceType: facets.priceType,
      maxPriceIdr: facets.maxBudget ?? undefined,
    });

    const topMatches = filterAndRankCandidates(candidates, facets, { limit: 3 });
    const publicMatches = topMatches.map((item) => {
      const { similarity: _sim, ...rest } = item;
      void _sim;
      return rest;
    });

    const wantsAddToCart = /\b(add|put|tambah|masukin)\b.*\b(cart|bag|keranjang)\b/i.test(q);
    const autoAddTarget =
      wantsAddToCart && publicMatches[0] && !publicMatches[0].isFree ? publicMatches[0] : null;

    const catalogContext = publicMatches
      .map(
        (s) =>
          `- [${s.catalogNo}] ${s.title} by ${s.composer} | ${s.instrument} | ${s.difficulty} | ${s.keySignature} | ${s.pages} pages | ${s.isFree ? "FREE" : `Rp ${s.priceIdr.toLocaleString("id-ID")}`}`
      )
      .join("\n");

    const { systemPrompt, userPrompt } = buildGuardedAssistantPrompts({
      userMessage: q,
      catalogContext,
      history: body.history,
    });

    const ai = await runActiveAiPrompt({
      systemPrompt,
      userPrompt,
    });

    const outputCheck = validateAssistantOutput(ai.text);
    if (outputCheck.isOffTopic || outputCheck.leaked) {
      logWarn({
        trace,
        category: "SECURITY_AUDIT",
        action: "ai.assistant.output_guardrail",
        message: outputCheck.leaked
          ? "Scrubbed sensitive output from assistant response"
          : "Blocked off-topic response from assistant",
        http: { method: "POST", path: "/api/ai/assistant", statusCode: 200 },
      });
      return NextResponse.json({
        reply: outputCheck.text,
        traces: [],
        matchedScores: [],
        autoAddScoreId: null,
      });
    }

    return NextResponse.json({
      reply: outputCheck.text,
      traces: [
        ...(publicMatches.length > 0
          ? [
              {
                tool: "Catalog",
                summary: `Found ${publicMatches.length} matching ${publicMatches.length === 1 ? "score" : "scores"}`,
              },
            ]
          : []),
        ...(autoAddTarget
          ? [{ tool: "Cart", summary: `Added ${autoAddTarget.title} to cart` }]
          : []),
      ],
      matchedScores: publicMatches,
      autoAddScoreId: autoAddTarget?.id ?? null,
    });
  } catch (err) {
    return handleApiError(err, req);
  }
}
