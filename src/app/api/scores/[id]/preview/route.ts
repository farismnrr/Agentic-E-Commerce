import { NextResponse } from "next/server";
import { NotFoundError } from "@/server/domain/errors";
import { queryOne } from "@/server/infrastructure/postgres/db";
import { getPublicObjectStream } from "@/server/infrastructure/s3/storage";
import { handleApiError } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const row = await queryOne<{ preview_image_key: string }>(
      `SELECT preview_image_key FROM scores WHERE id = $1`,
      [id]
    );
    if (!row) {
      throw new NotFoundError(`Score "${id}" was not found.`);
    }

    const obj = await getPublicObjectStream(row.preview_image_key);
    if (!obj.Body) {
      throw new NotFoundError("Preview image is missing from storage.");
    }

    const bytes = await obj.Body.transformToByteArray();
    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": obj.ContentType || "image/png",
        "Cache-Control": "public, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return handleApiError(err, req);
  }
}
