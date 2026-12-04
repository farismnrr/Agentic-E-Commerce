import { NextResponse } from "next/server";
import { z } from "zod";
import { registerCustomer } from "@/server/application/auth";
import { handleApiError, parseJsonBody } from "@/server/infrastructure/http/rfc9457";
import { enforceDistributedRateLimit } from "@/server/infrastructure/http/rate-limit-postgres";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email().max(160),
    password: z.string().min(8).max(128),
  })
  .strict();

export async function POST(req: Request) {
  try {
    await enforceDistributedRateLimit(req, "auth:register", 15, 60_000);
    const body = await parseJsonBody(req, (data) => registerSchema.parse(data));
    const user = await registerCustomer(body);
    return NextResponse.json({ user }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return handleApiError(err, req);
  }
}
