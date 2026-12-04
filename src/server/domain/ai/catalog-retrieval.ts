export interface CatalogScoreCandidate {
  id: string;
  title: string;
  composer: string;
  arranger?: string;
  era: string;
  instrument: string;
  difficulty: string;
  priceIdr: number;
  isFree: boolean;
  description: string;
  similarity?: number;
}

export interface QueryFacets {
  priceType: "all" | "free" | "paid";
  maxBudget: number | null;
  difficulty: "Beginner" | "Intermediate" | "Advanced" | "Concert" | null;
  exactInstrument: "Solo Piano" | "Classical Guitar" | "Jazz Piano" | null;
  instrument: "guitar" | "jazz" | "piano" | "violin" | null;
  eraHint: "anime" | "game" | "indonesian" | "j-pop" | null;
  entityTokens: string[];
  hasDisjunction?: boolean;
}

export interface HistoryTurn {
  role: "user" | "assistant";
  text: string;
}

const GENERIC_QUERY_STOPWORDS = new Set([
  "recommend",
  "recommended",
  "recommendations",
  "score",
  "scores",
  "sheet",
  "sheets",
  "music",
  "musik",
  "soundtrack",
  "ost",
  "song",
  "songs",
  "lagu",
  "pdf",
  "cart",
  "keranjang",
  "add",
  "put",
  "please",
  "find",
  "search",
  "looking",
  "want",
  "give",
  "show",
  "with",
  "for",
  "the",
  "and",
  "from",
  "that",
  "this",
  "under",
  "below",
  "max",
  "maks",
  "free",
  "gratis",
  "paid",
  "beginner",
  "pemula",
  "easy",
  "mudah",
  "intermediate",
  "menengah",
  "medium",
  "advanced",
  "sulit",
  "hard",
  "mahir",
  "concert",
  "konser",
  "virtuoso",
  "piano",
  "guitar",
  "gitar",
  "acoustic",
  "fingerstyle",
  "solo",
  "classical",
  "klasik",
  "jazz",
  "violin",
  "biola",
  "anime",
  "game",
  "pop",
  "indonesian",
  "indo",
  "jpop",
  "budget",
  "cheap",
  "murah",
  "price",
  "harga",
  "buy",
  "beli",
  "bag",
  "tambah",
  "masukin",
  "cari",
  "carikan",
  "partitur",
  "mood",
  "relaxing",
  "sad",
  "happy",
  "emotional",
  "epic",
  "energetic",
  "warmup",
  "practice",
  "study",
  "studies",
  "edition",
  "editions",
  "piece",
  "pieces",
  "any",
  "some",
  "have",
  "you",
  "got",
  "about",
  "into",
  "can",
  "could",
  "would",
  "should",
  "will",
  "may",
  "might",
  "help",
  "tell",
  "need",
  "needs",
  "like",
  "love",
  "play",
  "playing",
  "learn",
  "learning",
  "start",
  "starting",
  "best",
  "good",
  "great",
  "nice",
  "cool",
  "top",
  "new",
  "something",
  "anything",
  "what",
  "which",
  "where",
  "who",
  "how",
  "why",
  "are",
  "there",
  "here",
  "just",
  "really",
  "very",
  "more",
  "most",
  "other",
  "another",
  "also",
  "only",
  "still",
  "not",
  "dont",
  "doesnt",
  "cant",
  "wont",
  "thanks",
  "thank",
  "hello",
  "hey",
  "bisa",
  "tolong",
  "bantu",
  "mau",
  "ingin",
  "suka",
  "buat",
  "untuk",
  "yang",
  "ada",
  "dong",
  "cuy",
  "nih",
  "gak",
  "tidak",
  "lagi",
  "main",
  "belajar",
  "rekomendasi",
  "rekomendasikan",
  "kasih",
  "coba",
  "lihat",
  "tampilin",
  "sama",
  "atau",
  "dan",
  "kalau",
  "kalo",
  "tapi",
  "cuma",
  "aja",
  "saja",
  "bang",
  "bro",
  "min",
  "kak",
  "all",
  "catalog",
  "catalogue",
  "available",
  "list",
  "browse",
  "daftar",
  "semua",
  "apa",
  "your",
  "our",
  "store",
  "solstave",
  "popular",
  "featured",
  "latest",
  "options",
  "selection",
  "library",
  "digital",
  "printable",
  "pilihan",
  "koleksi",
  "toko",
]);

/**
 * Extracts structured catalog facets and named entity tokens from a user query.
 */
export function extractQueryFacets(query: string): QueryFacets {
  const lower = query.toLowerCase();

  const priceType: "all" | "free" | "paid" = /\b(free|gratis)\b/i.test(query)
    ? "free"
    : /\b(paid|berbayar|premium|bayar)\b/i.test(query)
      ? "paid"
      : "all";

  const priceMatch = lower.match(
    /(?:under|below|<|max|maks|di\s+bawah)\s*(?:rp\.?\s*)?(\d+(?:\.\d+)?)(k)?/
  );
  let maxBudget: number | null = null;
  if (priceMatch) {
    const rawNum = priceMatch[1].replace(/\./g, "");
    const parsed = parseInt(rawNum, 10);
    if (!Number.isNaN(parsed)) {
      maxBudget = priceMatch[2] || parsed < 1000 ? parsed * 1000 : parsed;
    }
  }

  let difficulty: QueryFacets["difficulty"] = null;
  if (/\b(beginner|pemula|easy|mudah)\b/i.test(query)) {
    difficulty = "Beginner";
  } else if (/\b(intermediate|menengah|medium)\b/i.test(query)) {
    difficulty = "Intermediate";
  } else if (/\b(advanced|sulit|hard|mahir)\b/i.test(query)) {
    difficulty = "Advanced";
  } else if (/\b(concert|konser|virtuoso)\b/i.test(query)) {
    difficulty = "Concert";
  }

  let exactInstrument: QueryFacets["exactInstrument"] = null;
  let instrument: QueryFacets["instrument"] = null;
  if (/\bjazz(\s+piano)?\b/i.test(query)) {
    exactInstrument = "Jazz Piano";
    instrument = "jazz";
  } else if (/\bsolo\s+piano\b/i.test(query)) {
    exactInstrument = "Solo Piano";
    instrument = "piano";
  } else if (/\b(classical\s+guitar|guitar|gitar|acoustic|fingerstyle)\b/i.test(query)) {
    exactInstrument = "Classical Guitar";
    instrument = "guitar";
  } else if (/\bpiano\b/i.test(query)) {
    instrument = "piano";
  } else if (/\b(violin|biola)\b/i.test(query)) {
    instrument = "violin";
  }

  let eraHint: QueryFacets["eraHint"] = null;
  if (/\banime\b/i.test(query)) {
    eraHint = "anime";
  } else if (/\bgame\b/i.test(query)) {
    eraHint = "game";
  } else if (/\b(indonesian|indo)\b/i.test(query)) {
    eraHint = "indonesian";
  } else if (/\bj-?pop\b/i.test(query)) {
    eraHint = "j-pop";
  }

  const rawTokens = lower.split(/[^a-z0-9]+/).filter(Boolean);
  const entityTokens = Array.from(
    new Set(
      rawTokens.filter(
        (t) =>
          (t.length >= 3 || t === "86") &&
          !GENERIC_QUERY_STOPWORDS.has(t) &&
          !/^\d+k?$/.test(t)
      )
    )
  );

  return {
    priceType,
    maxBudget,
    difficulty,
    exactInstrument,
    instrument,
    eraHint,
    entityTokens,
    hasDisjunction: /\b(or|atau)\b/i.test(query),
  };
}

/**
 * Resolves multi-turn facet carry-over and builds a contextualized search query string.
 */
export function resolveConversationalFacets(
  currentMessage: string,
  history?: HistoryTurn[]
): { facets: QueryFacets; searchText: string } {
  const current = extractQueryFacets(currentMessage);
  const merged: QueryFacets = { ...current };

  if (current.entityTokens.length === 0 && history && history.length > 0) {
    const recentUserTurns = history
      .filter((t) => t.role === "user")
      .slice(-3)
      .reverse();

    for (const turn of recentUserTurns) {
      const carried = extractQueryFacets(turn.text);
      if (!merged.difficulty && carried.difficulty) merged.difficulty = carried.difficulty;
      if (!merged.exactInstrument && !merged.instrument) {
        if (carried.exactInstrument) merged.exactInstrument = carried.exactInstrument;
        if (carried.instrument) merged.instrument = carried.instrument;
      }
      if (merged.priceType === "all" && carried.priceType !== "all") {
        merged.priceType = carried.priceType;
      }
      if (merged.maxBudget === null && carried.maxBudget !== null) {
        merged.maxBudget = carried.maxBudget;
      }
      if (!merged.eraHint && carried.eraHint) merged.eraHint = carried.eraHint;
      if (carried.entityTokens.length > 0) break;
    }
  }

  const contextParts = [
    merged.priceType === "all" ? null : merged.priceType,
    merged.difficulty,
    merged.exactInstrument ?? merged.instrument,
    merged.eraHint,
    currentMessage.trim(),
  ].filter((p): p is string => Boolean(p));

  const searchText = Array.from(new Set(contextParts)).join(" ");
  return { facets: merged, searchText };
}

/**
 * Applies strict metadata facets, named entity matching, and cosine similarity cutoff.
 * Never pads results with unrelated scores when a named entity or strict facet yields fewer items.
 */
export function filterAndRankCandidates<T extends CatalogScoreCandidate>(
  candidates: T[],
  facets: QueryFacets,
  options?: { limit?: number; minSimilarity?: number }
): T[] {
  const limit = options?.limit ?? 3;
  const hasHardFacet =
    facets.priceType !== "all" ||
    facets.maxBudget !== null ||
    facets.difficulty !== null ||
    facets.exactInstrument !== null ||
    facets.instrument !== null ||
    facets.eraHint !== null;
  const minSimilarity = options?.minSimilarity ?? (hasHardFacet ? 0.25 : 0.35);

  const facetFiltered = candidates.filter((s) => {
    if (facets.priceType === "free" && !s.isFree) return false;
    if (facets.priceType === "paid" && s.isFree) return false;
    if (facets.maxBudget !== null && s.priceIdr > facets.maxBudget) return false;
    if (facets.difficulty && s.difficulty.toLowerCase() !== facets.difficulty.toLowerCase()) {
      return false;
    }
    if (facets.exactInstrument && s.instrument !== facets.exactInstrument) {
      return false;
    }
    if (facets.instrument && !s.instrument.toLowerCase().includes(facets.instrument)) {
      return false;
    }
    if (facets.eraHint && facets.entityTokens.length === 0) {
      const hay = `${s.era} ${s.title} ${s.description}`.toLowerCase();
      if (!hay.includes(facets.eraHint)) return false;
    }
    return true;
  });

  if (facets.entityTokens.length > 0) {
    const scored = facetFiltered
      .map((s) => {
        const hay = `${s.title} ${s.composer} ${s.arranger ?? ""} ${s.era} ${s.description}`.toLowerCase();
        const entityHits = facets.entityTokens.filter((t) => hay.includes(t)).length;
        const matchesEra = facets.eraHint ? hay.includes(facets.eraHint) : false;
        return { score: s, entityHits, matchesEra };
      })
      .filter((entry) =>
        facets.eraHint && facets.hasDisjunction
          ? entry.entityHits > 0 || entry.matchesEra
          : entry.entityHits > 0
      )
      .sort((a, b) => {
        const aHasEntity = a.entityHits > 0 ? 1 : 0;
        const bHasEntity = b.entityHits > 0 ? 1 : 0;
        if (bHasEntity !== aHasEntity) return bHasEntity - aHasEntity;
        if (b.entityHits !== a.entityHits) return b.entityHits - a.entityHits;
        const aEra = a.matchesEra ? 1 : 0;
        const bEra = b.matchesEra ? 1 : 0;
        if (bEra !== aEra) return bEra - aEra;
        return (b.score.similarity ?? 0) - (a.score.similarity ?? 0);
      });

    return scored.slice(0, limit).map((entry) => entry.score);
  }

  const sorted = [...facetFiltered].sort(
    (a, b) => (b.similarity ?? 0) - (a.similarity ?? 0)
  );
  const aboveCutoff = sorted.filter(
    (s) => s.similarity === undefined || s.similarity >= minSimilarity
  );
  return (aboveCutoff.length > 0 ? aboveCutoff : sorted).slice(0, limit);
}
