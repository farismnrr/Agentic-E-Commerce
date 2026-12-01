import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { revokeRefreshToken } from "@/server/application/auth";
import { clearSessionCookies, REFRESH_COOKIE_NAME } from "@/server/infrastructure/auth/jwt";
import { handleApiError } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const cookieStore = await cookies();
    const rawRefresh = cookieStore.get(REFRESH_COOKIE_NAME)?.value;
    await revokeRefreshToken(rawRefresh);
    await clearSessionCookies();
    return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return handleApiError(err, req);
  }
}
