import { NextResponse } from "next/server";
import {
  parseProgram,
  submitSubscriptionCode,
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
  const instance = new URL(req.url).pathname;
  try {
    await requireAdmin();
    const { program: raw } = await context.params;
    const program = parseProgram(raw);
    if (!program) {
      return problemJson(404, "not_found", "Not Found", "Unknown subscription program.", instance);
    }

    let code = "";
    try {
      const body = (await req.json()) as { code?: unknown };
      if (typeof body.code !== "string") {
        return problemJson(400, "invalid_body", "Bad Request", "Field 'code' must be a string.", instance);
      }
      code = body.code;
    } catch {
      return problemJson(400, "invalid_body", "Bad Request", "Request body must be valid JSON.", instance);
    }

    await submitSubscriptionCode(program, code);
    return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof SubscriptionError) {
      return problemJson(err.status, err.code, "Subscription Error", err.message, instance);
    }
    return handleApiError(err, req);
  }
}
