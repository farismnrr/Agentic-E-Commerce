const VOYAGE_ENDPOINT = "https://api.voyageai.com/v1/embeddings";

export type VoyageInputType = "document" | "query";

export async function embedTexts(
  texts: string[],
  inputType: VoyageInputType
): Promise<number[][]> {
  const apiKey = process.env.VOYAGE_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("VOYAGE_API_KEY environment variable is required");
  }

  const model = process.env.EMBEDDING_MODEL?.trim() || "voyage-3.5-lite";
  const dimensions = parseInt(process.env.EMBEDDING_DIMENSIONS?.trim() || "1024", 10);

  const res = await fetch(VOYAGE_ENDPOINT, {
    method: "POST",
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
