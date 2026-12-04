import { NextResponse } from "next/server";
import { z } from "zod";
import { requestPasswordReset } from "@/server/application/auth";
import { handleApiError, parseJsonBody } from "@/server/infrastructure/http/rfc9457";
import { enforceDistributedRateLimit } from "@/server/infrastructure/http/rate-limit-postgres";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const forgotPasswordSchema = z
  .object({
    email: z.string().trim().email().max(160),
  })
  .strict();

export async function POST(req: Request) {
  try {
    await enforceDistributedRateLimit(req, "auth:forgot-password", 5, 60_000);
    const body = await parseJsonBody(req, (data) => forgotPasswordSchema.parse(data));
    await requestPasswordReset(body.email);
    return NextResponse.json(
      {
        message: "If an account exists for that email, a password reset link has been sent.",
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return handleApiError(err, req);
  }
}
