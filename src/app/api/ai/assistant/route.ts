import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getScoreById,
  listScores,
} from "@/server/infrastructure/postgres/repositories";
import { embedTexts, toPgVectorLiteral } from "@/server/infrastructure/voyage/embeddings";
import { runActiveAiAgentTurn } from "@/server/infrastructure/ai/runner";
import {
  handleApiError,
  parseJsonBody,
} from "@/server/infrastructure/http/rfc9457";
import { enforceDistributedRateLimit } from "@/server/infrastructure/http/rate-limit-postgres";
import {
  filterAndRankCandidates,
  resolveConversationalFacets,
} from "@/server/domain/ai/catalog-retrieval";
import {
  type CatalogSearchPort,
  runAiConcierge,
} from "@/server/application/ai-concierge";
import {
  extractTraceFromRequest,
  logWarn,
} from "@/server/infrastructure/observability/logger";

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
    await enforceDistributedRateLimit(req, "ai:assistant", 20, 60_000);
    const body = await parseJsonBody(req, (data) => assistantSchema.parse(data));
    const trace = extractTraceFromRequest(req);

    const catalogPort: CatalogSearchPort = {
      async search(args) {
        const { facets, searchText } = resolveConversationalFacets(
          args.query,
          body.history
        );
        const effectiveDifficulty = args.difficulty ?? facets.difficulty ?? undefined;
        const effectivePriceType = args.priceType ?? facets.priceType;
        const effectiveMaxBudget = args.maxPriceIdr ?? facets.maxBudget ?? undefined;
        const EXACT_INSTRUMENTS = new Set(["Solo Piano", "Classical Guitar", "Jazz Piano"]);
        const rawInstrument = args.instrument?.trim();
        const effectiveInstrument =
          rawInstrument && EXACT_INSTRUMENTS.has(rawInstrument)
            ? rawInstrument
            : facets.exactInstrument ?? undefined;
        const effectiveInstrumentLike = !effectiveInstrument
          ? rawInstrument || facets.instrument || undefined
          : undefined;

        const [vec] = await embedTexts([searchText], "query");
        const vectorLiteral = toPgVectorLiteral(vec);

        const candidates = await listScores({
          queryVectorLiteral: vectorLiteral,
          instrument: effectiveInstrument,
          instrumentLike: effectiveInstrumentLike,
          difficulty: effectiveDifficulty,
          priceType: effectivePriceType,
          maxPriceIdr: effectiveMaxBudget,
        });

        return filterAndRankCandidates(
          candidates,
          {
            ...facets,
            difficulty: effectiveDifficulty ?? null,
            priceType: effectivePriceType,
            maxBudget: effectiveMaxBudget ?? null,
          },
          { limit: args.limit ?? 3 }
        );
      },

      async getByIdOrCatalogNo(params) {
        if (params.scoreId) {
          return getScoreById(params.scoreId);
        }
        if (params.catalogNo) {
          const all = await listScores({});
          return (
            all.find(
              (s) => s.catalogNo.toLowerCase() === params.catalogNo!.toLowerCase()
            ) ?? null
          );
        }
        return null;
      },

      async getByIds(scoreIds) {
        const results = await Promise.all(scoreIds.map((id) => getScoreById(id)));
        return results.filter((s): s is NonNullable<typeof s> => s !== null);
      },
    };

    const result = await runAiConcierge(
      {
        message: body.message,
        history: body.history,
      },
      {
        catalog: catalogPort,
        model: {
          completeTurn: runActiveAiAgentTurn,
        },
        onSecurityEvent(event) {
          logWarn({
            trace,
            category: "SECURITY_AUDIT",
            action: event.action,
            message: event.message,
            http: { method: "POST", path: "/api/ai/assistant", statusCode: 200 },
          });
        },
      }
    );

    return NextResponse.json({
      reply: result.reply,
      traces: result.traces,
      matchedScores: result.matchedScores,
      autoAddScoreId: result.autoAddScoreId,
    });
  } catch (err) {
    return handleApiError(err, req);
  }
}
