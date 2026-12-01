import { NextResponse } from "next/server";
import { requireAdmin } from "@/server/infrastructure/auth/jwt";
import { listOrders } from "@/server/infrastructure/postgres/repositories";
import { handleApiError } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const orders = await listOrders();
    return NextResponse.json({ orders }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return handleApiError(err, req);
  }
}
