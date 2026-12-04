import { z } from "zod";

export const searchCatalogArgsSchema = z
  .object({
    query: z.string().trim().min(1).max(300),
    instrument: z.string().trim().max(80).optional(),
    difficulty: z.enum(["Beginner", "Intermediate", "Advanced", "Concert"]).optional(),
    priceType: z.enum(["all", "free", "paid"]).optional(),
    maxPriceIdr: z.number().int().nonnegative().max(10_000_000).optional(),
    eraHint: z.string().trim().max(60).optional(),
    limit: z.number().int().min(1).max(5).optional(),
  })
  .strict();

export const getScoreDetailsArgsSchema = z
  .object({
    scoreId: z.string().trim().min(1).max(120).optional(),
    catalogNo: z.string().trim().min(1).max(40).optional(),
  })
  .strict()
  .refine((v) => Boolean(v.scoreId || v.catalogNo), {
    message: "Either scoreId or catalogNo must be provided.",
  });

export const compareScoresArgsSchema = z
  .object({
    scoreIds: z.array(z.string().trim().min(1).max(120)).min(2).max(3),
  })
  .strict();

export const proposeAddToCartArgsSchema = z
  .object({
    scoreId: z.string().trim().min(1).max(120),
    reason: z.string().trim().max(240).optional(),
  })
  .strict();

export type SearchCatalogArgs = z.infer<typeof searchCatalogArgsSchema>;
export type GetScoreDetailsArgs = z.infer<typeof getScoreDetailsArgsSchema>;
export type CompareScoresArgs = z.infer<typeof compareScoresArgsSchema>;
export type ProposeAddToCartArgs = z.infer<typeof proposeAddToCartArgsSchema>;

export type AllowedAgentToolName =
  | "search_catalog"
  | "get_score_details"
  | "compare_scores"
  | "propose_add_to_cart";

export const ALLOWED_AGENT_TOOLS: ReadonlySet<string> = new Set<AllowedAgentToolName>([
  "search_catalog",
  "get_score_details",
  "compare_scores",
  "propose_add_to_cart",
]);

export interface AgentToolJsonDefinition {
  name: AllowedAgentToolName;
  description: string;
  inputSchema: Record<string, unknown>;
}

/**
 * Least-privilege tool definitions exposed to the AI Concierge (OWASP LLM06 compliant).
 * No payment execution, checkout finalization, SQL, or admin mutation tools are ever exposed.
 */
export const AGENT_TOOL_DEFINITIONS: readonly AgentToolJsonDefinition[] = [
  {
    name: "search_catalog",
    description:
      "Search the Solstave digital sheet music catalog using hybrid semantic + metadata filters. Always call this before recommending scores.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Natural language search query describing the desired music or mood.",
        },
        instrument: {
          type: "string",
          description: "Optional instrument filter, e.g. 'Solo Piano', 'Classical Guitar', 'Jazz Piano', 'Violin'.",
        },
        difficulty: {
          type: "string",
          enum: ["Beginner", "Intermediate", "Advanced", "Concert"],
        },
        priceType: {
          type: "string",
          enum: ["all", "free", "paid"],
        },
        maxPriceIdr: {
          type: "integer",
          description: "Maximum price in Indonesian Rupiah (IDR).",
        },
        eraHint: {
          type: "string",
          description: "Optional genre/era hint such as 'anime', 'game', 'classical', 'jazz'.",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 5,
        },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "get_score_details",
    description:
      "Fetch full metadata for a specific sheet music score by scoreId or catalogNo.",
    inputSchema: {
      type: "object",
      properties: {
        scoreId: { type: "string" },
        catalogNo: { type: "string" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "compare_scores",
    description:
      "Compare 2 or 3 sheet music scores side-by-side (difficulty, tempo, pages, key signature, price).",
    inputSchema: {
      type: "object",
      properties: {
        scoreIds: {
          type: "array",
          items: { type: "string" },
          minItems: 2,
          maxItems: 3,
        },
      },
      required: ["scoreIds"],
      additionalProperties: false,
    },
  },
  {
    name: "propose_add_to_cart",
    description:
      "Propose adding a verified paid score to the customer's browser shopping cart. Never completes payment or checkout.",
    inputSchema: {
      type: "object",
      properties: {
        scoreId: { type: "string" },
        reason: { type: "string" },
      },
      required: ["scoreId"],
      additionalProperties: false,
    },
  },
];

export type ValidatedToolCall =
  | { ok: true; name: "search_catalog"; args: SearchCatalogArgs }
  | { ok: true; name: "get_score_details"; args: GetScoreDetailsArgs }
  | { ok: true; name: "compare_scores"; args: CompareScoresArgs }
  | { ok: true; name: "propose_add_to_cart"; args: ProposeAddToCartArgs }
  | { ok: false; reason: "unauthorized_tool" | "invalid_arguments"; detail: string };

/**
 * Enforces OWASP LLM06 (Excessive Agency) by rejecting any tool outside the
 * read/propose allowlist and validating arguments strictly with Zod.
 */
export function validateToolCall(
  name: string,
  rawArgs: unknown
): ValidatedToolCall {
  if (!ALLOWED_AGENT_TOOLS.has(name)) {
    return {
      ok: false,
      reason: "unauthorized_tool",
      detail: `Tool "${name}" is not permitted for the AI Concierge.`,
    };
  }

  const parsedArgs = rawArgs ?? {};
  try {
    switch (name as AllowedAgentToolName) {
      case "search_catalog":
        return {
          ok: true,
          name: "search_catalog",
          args: searchCatalogArgsSchema.parse(parsedArgs),
        };
      case "get_score_details":
        return {
          ok: true,
          name: "get_score_details",
          args: getScoreDetailsArgsSchema.parse(parsedArgs),
        };
      case "compare_scores":
        return {
          ok: true,
          name: "compare_scores",
          args: compareScoresArgsSchema.parse(parsedArgs),
        };
      case "propose_add_to_cart":
        return {
          ok: true,
          name: "propose_add_to_cart",
          args: proposeAddToCartArgsSchema.parse(parsedArgs),
        };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid tool arguments";
    return {
      ok: false,
      reason: "invalid_arguments",
      detail: `Invalid arguments for tool "${name}": ${msg}`,
    };
  }
}
