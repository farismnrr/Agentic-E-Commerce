import { NextResponse } from "next/server";
import { getOptionalSession } from "@/server/infrastructure/auth/jwt";
import { listScores } from "@/server/infrastructure/postgres/repositories";
import { embedTexts, toPgVectorLiteral } from "@/server/infrastructure/voyage/embeddings";
import { handleApiError } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const q = url.searchParams.get("q")?.trim() || "";
    const instrument = url.searchParams.get("instrument")?.trim() || undefined;
    const difficulty = url.searchParams.get("difficulty")?.trim() || undefined;
    const collection = url.searchParams.get("collection")?.trim() || undefined;
    const priceTypeParam = url.searchParams.get("priceType")?.trim();
    const priceType =
      priceTypeParam === "free" || priceTypeParam === "paid" ? priceTypeParam : "all";
    const sortParam = url.searchParams.get("sort")?.trim();
    const sort =
      sortParam === "price-asc" || sortParam === "price-desc" ? sortParam : "featured";
    const useSemantic = url.searchParams.get("semantic") === "true" && q.length >= 3;

    const session = await getOptionalSession();

    let queryVectorLiteral: string | undefined;
    if (useSemantic) {
      const [vec] = await embedTexts([q], "query");
      queryVectorLiteral = toPgVectorLiteral(vec);
    }

    const scores = await listScores({
      instrument,
      difficulty,
      collection,
      priceType,
      sort,
      keyword: q || undefined,
      queryVectorLiteral,
      userId: session?.id,
    });

    return NextResponse.json({ scores });
  } catch (err) {
    return handleApiError(err, req);
  }
}
