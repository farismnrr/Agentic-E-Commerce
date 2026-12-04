import { NextResponse } from "next/server";
import { z } from "zod";
import { confirmPasswordReset } from "@/server/application/auth";
import { handleApiError, parseJsonBody } from "@/server/infrastructure/http/rfc9457";
import { enforceDistributedRateLimit } from "@/server/infrastructure/http/rate-limit-postgres";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(16).max(256),
    newPassword: z.string().min(8).max(128),
  })
  .strict();

export async function POST(req: Request) {
  try {
    await enforceDistributedRateLimit(req, "auth:reset-password", 10, 60_000);
    const body = await parseJsonBody(req, (data) => resetPasswordSchema.parse(data));
    await confirmPasswordReset({
      token: body.token,
      newPassword: body.newPassword,
    });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return handleApiError(err, req);
  }
}
