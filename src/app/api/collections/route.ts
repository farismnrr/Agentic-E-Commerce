import { NextResponse } from "next/server";
import { listCollections } from "@/server/infrastructure/postgres/repositories";
import { handleApiError } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const featuredOnly = new URL(req.url).searchParams.get("featured") === "true";
    const collections = await listCollections(featuredOnly);
    return NextResponse.json({ collections });
  } catch (err) {
    return handleApiError(err, req);
  }
}
