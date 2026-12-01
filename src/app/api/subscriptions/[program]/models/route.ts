import { NextResponse } from "next/server";
import {
  getSubscriptionModels,
  parseProgram,
  SubscriptionError,
} from "@/lib/ai/cli-subscriptions";
import { requireAdmin } from "@/server/infrastructure/auth/jwt";
import { handleApiError } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function problemResponse(
  status: number,
  title: string,
  detail: string,
  type: string,
  instance: string
) {
  return NextResponse.json(
    { type, title, status, detail, instance },
    {
      status,
      headers: {
        "Content-Type": "application/problem+json",
        "Cache-Control": "no-store",
      },
    }
  );
}

export async function GET(
  req: Request,
  context: { params: Promise<{ program: string }> }
) {
  const instance = new URL(req.url).pathname;
  try {
    await requireAdmin();
    const { program: raw } = await context.params;
    const program = parseProgram(raw);
    if (!program) {
      return problemResponse(
        404,
        "Not Found",
        `Unknown subscription program: ${raw}`,
        "https://solstave.com/problems/not-found",
        instance
      );
    }

    const models = await getSubscriptionModels(program);
    return NextResponse.json({ models }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof SubscriptionError) {
      return problemResponse(
        err.status,
        "Subscription Provider Error",
        err.message,
        `https://solstave.com/problems/${err.code}`,
        instance
      );
    }
    return handleApiError(err, req);
  }
}
