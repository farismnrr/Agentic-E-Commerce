import { NextResponse } from "next/server";
import { getPublicJwks } from "@/server/infrastructure/auth/jwt";
import { handleApiError } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const jwks = await getPublicJwks();
    return NextResponse.json(jwks, {
      headers: { "Cache-Control": "public, max-age=300" },
    });
  } catch (err) {
    return handleApiError(err, req);
  }
}
