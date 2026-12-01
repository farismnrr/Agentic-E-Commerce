import { NextResponse } from "next/server";
import { ForbiddenError, NotFoundError } from "@/server/domain/errors";
import { getOptionalSession, requireAuth } from "@/server/infrastructure/auth/jwt";
import { queryOne } from "@/server/infrastructure/postgres/db";
import { getStoreSettingsRow } from "@/server/infrastructure/postgres/repositories";
import {
  getPrivateDownloadSignedUrl,
  getPrivateObjectStream,
} from "@/server/infrastructure/s3/storage";
import { handleApiError } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const row = await queryOne<{
      id: string;
      catalog_no: string;
      is_free: boolean;
      private_pdf_key: string;
    }>(`SELECT id, catalog_no, is_free, private_pdf_key FROM scores WHERE id = $1`, [id]);

    if (!row) {
      throw new NotFoundError(`Score "${id}" was not found.`);
    }

    if (!row.is_free) {
      const user = await requireAuth();
      if (user.role !== "admin") {
        const entitlement = await queryOne<{ score_id: string }>(
          `SELECT score_id FROM entitlements
           WHERE user_id = $1 AND score_id = $2 AND revoked_at IS NULL`,
          [user.id, row.id]
        );
        if (!entitlement) {
          throw new ForbiddenError(
            "Purchase this score to unlock the full printable PDF download."
          );
        }
      }
    } else {
      await getOptionalSession();
    }

    const url = new URL(req.url);
    if (url.searchParams.get("mode") === "signed-url") {
      const settings = await getStoreSettingsRow();
      const expiresSeconds = (settings?.signed_url_minutes ?? 15) * 60;
      const signedUrl = await getPrivateDownloadSignedUrl(
        row.private_pdf_key,
        `${row.catalog_no}.pdf`,
        expiresSeconds
      );
      return NextResponse.json(
        { url: signedUrl, expiresInSeconds: expiresSeconds },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const obj = await getPrivateObjectStream(row.private_pdf_key);
    if (!obj.Body) {
      throw new NotFoundError("Master PDF file is missing from private storage.");
    }
    const bytes = await obj.Body.transformToByteArray();
    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${row.catalog_no}.pdf"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return handleApiError(err, req);
  }
}
