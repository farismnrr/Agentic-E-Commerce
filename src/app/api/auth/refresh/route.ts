import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { UnauthorizedError } from "@/server/domain/errors";
import { rotateRefreshSession } from "@/server/application/auth";
import { REFRESH_COOKIE_NAME } from "@/server/infrastructure/auth/jwt";
import { handleApiError } from "@/server/infrastructure/http/rfc9457";
import { enforceDistributedRateLimit } from "@/server/infrastructure/http/rate-limit-postgres";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    await enforceDistributedRateLimit(req, "auth:refresh", 30, 60_000);
    const cookieStore = await cookies();
    const rawRefresh = cookieStore.get(REFRESH_COOKIE_NAME)?.value;
    if (!rawRefresh) {
      throw new UnauthorizedError("No refresh session cookie present.");
    }
    const user = await rotateRefreshSession(rawRefresh);
    return NextResponse.json({ user }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return handleApiError(err, req);
  }
}
