const VOYAGE_ENDPOINT = "https://api.voyageai.com/v1/embeddings";

export type VoyageInputType = "document" | "query";

/**
 * Deterministic hash-based unit-vector generator for zero-dependency local demo mode.
 * Only used when EMBEDDING_PROVIDER=mock is explicitly configured.
 */
export function generateDeterministicMockEmbedding(
  text: string,
  dimensions = 1024
): number[] {
  const vec = new Array<number>(dimensions).fill(0);
  const tokens = text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);

  for (const token of tokens) {
    let h = 2166136261;
    for (let i = 0; i < token.length; i++) {
      h ^= token.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const idx1 = Math.abs(h) % dimensions;
    const idx2 = Math.abs(Math.imul(h, 31) ^ 0x9e3779b9) % dimensions;
    vec[idx1] += 1;
    vec[idx2] += 0.5;
  }

  let norm = 0;
  for (let i = 0; i < dimensions; i++) {
    norm += vec[i] * vec[i];
  }
  const mag = Math.sqrt(norm) || 1;
  return vec.map((v) => Number((v / mag).toFixed(6)));
}

export async function embedTexts(
  texts: string[],
  inputType: VoyageInputType
): Promise<number[][]> {
  const dimensions = parseInt(process.env.EMBEDDING_DIMENSIONS?.trim() || "1024", 10);

  if (process.env.EMBEDDING_PROVIDER?.trim().toLowerCase() === "mock") {
    return texts.map((t) => generateDeterministicMockEmbedding(t, dimensions));
  }

  const apiKey = process.env.VOYAGE_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("VOYAGE_API_KEY environment variable is required");
  }

  const model = process.env.EMBEDDING_MODEL?.trim() || "voyage-3.5-lite";

  const res = await fetch(VOYAGE_ENDPOINT, {
    method: "POST",
    signal: AbortSignal.timeout(15_000),
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      input: texts,
      model,
      input_type: inputType,
      output_dimension: dimensions,
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(`Voyage AI embedding failed (HTTP ${res.status}): ${errBody}`);
  }

  const json = (await res.json()) as {
    data?: Array<{ index: number; embedding: number[] }>;
  };

  if (!json.data || json.data.length !== texts.length) {
    throw new Error("Voyage AI returned unexpected embedding count");
  }

  return json.data
    .slice()
    .sort((a, b) => a.index - b.index)
    .map((item) => item.embedding);
}

export function toPgVectorLiteral(vec: number[]): string {
  return `[${vec.join(",")}]`;
}
