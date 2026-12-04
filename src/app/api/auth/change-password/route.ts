import { NextResponse } from "next/server";
import { z } from "zod";
import { changePassword } from "@/server/application/auth";
import { requireAuth } from "@/server/infrastructure/auth/jwt";
import { handleApiError, parseJsonBody } from "@/server/infrastructure/http/rfc9457";
import { enforceDistributedRateLimit } from "@/server/infrastructure/http/rate-limit-postgres";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(8).max(128),
  })
  .strict();

export async function POST(req: Request) {
  try {
    await enforceDistributedRateLimit(req, "auth:change-password", 10, 60_000);
    const user = await requireAuth();
    const body = await parseJsonBody(req, (data) => changePasswordSchema.parse(data));
    await changePassword({
      userId: user.id,
      currentPassword: body.currentPassword,
      newPassword: body.newPassword,
    });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return handleApiError(err, req);
  }
}
