import { MOCK_SCORES, type ScoreEdition, formatIdr } from "./mock-scores";

export interface AgentToolTrace {
  tool: "searchCatalog" | "compareArrangements" | "addToCart";
  summary: string;
}

export interface AgentResponse {
  reply: string;
  traces: AgentToolTrace[];
  matchedScores: ScoreEdition[];
  autoAddedScoreId?: string;
}

export function runMockAgenticQuery(rawInput: string): AgentResponse {
  const q = rawInput.toLowerCase();
  const traces: AgentToolTrace[] = [];

  // Parse constraints
  let filtered = [...MOCK_SCORES];
  const criteria: string[] = [];

  if (q.includes("piano")) {
    filtered = filtered.filter((s) => s.instrument.toLowerCase().includes("piano"));
    criteria.push("instrument=Piano");
  } else if (q.includes("violin") || q.includes("string") || q.includes("biola")) {
    filtered = filtered.filter(
      (s) =>
        s.instrument.toLowerCase().includes("violin") ||
        s.instrument.toLowerCase().includes("string")
    );
    criteria.push("instrument=Strings");
  } else if (q.includes("guitar") || q.includes("gitar")) {
    filtered = filtered.filter((s) => s.instrument.toLowerCase().includes("guitar"));
    criteria.push("instrument=Classical Guitar");
  } else if (q.includes("jazz")) {
    filtered = filtered.filter(
      (s) => s.era.toLowerCase().includes("jazz") || s.instrument.toLowerCase().includes("jazz")
    );
    criteria.push("genre=Jazz");
  }

  if (q.includes("beginner") || q.includes("pemula") || q.includes("easy")) {
    filtered = filtered.filter((s) => s.difficulty === "Beginner" || s.difficulty === "Intermediate");
    criteria.push("difficulty<=Intermediate");
  } else if (q.includes("intermediate") || q.includes("menengah")) {
    filtered = filtered.filter((s) => s.difficulty === "Intermediate");
    criteria.push("difficulty=Intermediate");
  } else if (q.includes("advanced") || q.includes("concert") || q.includes("sulit")) {
    filtered = filtered.filter((s) => s.difficulty === "Advanced" || s.difficulty === "Concert");
    criteria.push("difficulty>=Advanced");
  }

  if (q.includes("melancholy") || q.includes("sedih") || q.includes("nocturne") || q.includes("calm")) {
    const moodMatches = filtered.filter((s) =>
      s.moods.some((m) =>
        ["melancholy", "nocturnal", "intimate", "gentle", "serene"].includes(m.toLowerCase())
      )
    );
    if (moodMatches.length > 0) filtered = moodMatches;
    criteria.push("mood=Melancholy/Nocturnal");
  }

  if (q.includes("wedding") || q.includes("nikah") || q.includes("recital")) {
    const occMatches = filtered.filter((s) =>
      s.occasions.some((o) => o.toLowerCase().includes("wedding") || o.toLowerCase().includes("recital"))
    );
    if (occMatches.length > 0) filtered = occMatches;
    criteria.push("occasion=Recital/Wedding");
  }

  if (q.includes("indonesia") || q.includes("bengawan")) {
    filtered = MOCK_SCORES.filter((s) => s.collection === "indonesian-heritage");
    criteria.push("collection=Indonesian Heritage");
  }

  // Budget check (e.g., 75k, 75.000, 75000)
  const priceMatch = q.match(/(?:under|<|max)\s*(?:rp\.?\s*)?(\d+)(?:k|\.000)?/);
  if (priceMatch) {
    let maxPrice = parseInt(priceMatch[1], 10);
    if (maxPrice < 1000) maxPrice *= 1000;
    filtered = filtered.filter((s) => s.priceIdr <= maxPrice);
    criteria.push(`price<=${formatIdr(maxPrice)}`);
  }

  if (filtered.length === 0) {
    filtered = MOCK_SCORES.slice(0, 3);
  }

  const topMatches = filtered.slice(0, 3);
  traces.push({
    tool: "searchCatalog",
    summary: criteria.length > 0 ? criteria.join(", ") : "All scores",
  });

  if (q.includes("compare")) {
    traces.push({
      tool: "compareArrangements",
      summary: `Comparing ${topMatches.map((m) => m.catalogNo).join(" vs ")}`,
    });
  }

  let autoAddedScoreId: string | undefined;
  if (q.includes("add") || q.includes("cart")) {
    autoAddedScoreId = topMatches[0]?.id;
    if (autoAddedScoreId) {
      traces.push({
        tool: "addToCart",
        summary: `Added ${topMatches[0].catalogNo} (${topMatches[0].title}), Personal Study`,
      });
    }
  }

  const reply = autoAddedScoreId
    ? `Found ${topMatches.length} matching scores and added ${topMatches[0].title} (${formatIdr(topMatches[0].priceIdr)}) to your cart. Review your cart whenever you're ready to check out.`
    : `Searched the Solstave catalog (${criteria.length > 0 ? criteria.join(", ") : "featured catalog"}). Here are the ${topMatches.length} closest matches.`;

  return {
    reply,
    traces,
    matchedScores: topMatches,
    autoAddedScoreId,
  };
}
