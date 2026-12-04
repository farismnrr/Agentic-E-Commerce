import { NextResponse } from "next/server";
import { z } from "zod";
import { loginWithPassword } from "@/server/application/auth";
import { handleApiError, parseJsonBody } from "@/server/infrastructure/http/rfc9457";
import { enforceDistributedRateLimit } from "@/server/infrastructure/http/rate-limit-postgres";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const loginSchema = z
  .object({
    email: z.string().trim().email().max(160),
    password: z.string().min(1).max(128),
  })
  .strict();

export async function POST(req: Request) {
  try {
    await enforceDistributedRateLimit(req, "auth:login", 20, 60_000);
    const body = await parseJsonBody(req, (data) => loginSchema.parse(data));
    const user = await loginWithPassword(body);
    return NextResponse.json({ user }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return handleApiError(err, req);
  }
}
