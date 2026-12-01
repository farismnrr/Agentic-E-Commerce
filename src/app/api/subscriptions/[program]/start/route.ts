import { NextResponse } from "next/server";
import {
  parseProgram,
  startSubscriptionSignIn,
  SubscriptionError,
} from "@/lib/ai/cli-subscriptions";
import { requireAdmin } from "@/server/infrastructure/auth/jwt";
import { handleApiError, problemJson } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ program: string }> }
) {
  try {
    await requireAdmin();
    const { program: raw } = await context.params;
    const program = parseProgram(raw);
    if (!program) {
      return problemJson(404, "not_found", "Not Found", "Unknown subscription program.", new URL(req.url).pathname);
    }
    const prompt = await startSubscriptionSignIn(program);
    return NextResponse.json(prompt, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof SubscriptionError) {
      return problemJson(err.status, err.code, "Subscription Error", err.message, new URL(req.url).pathname);
    }
    return handleApiError(err, req);
  }
}
