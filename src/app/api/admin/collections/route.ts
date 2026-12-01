import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/server/infrastructure/auth/jwt";
import { withTransaction } from "@/server/infrastructure/postgres/db";
import { listCollections } from "@/server/infrastructure/postgres/repositories";
import { handleApiError, parseJsonBody } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createCollectionSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    slug: z.string().trim().min(1).max(80).optional(),
    subtitle: z.string().trim().max(240).default("Featured sheet music collection"),
    imageUrl: z.string().trim().min(1).max(300).default("/images/cover-piano-nocturne.webp"),
    featuredOnHome: z.boolean().default(true),
    span: z.enum(["md:col-span-2", "md:col-span-1"]).default("md:col-span-1"),
    scoreIds: z.array(z.string().trim().min(1)).default([]),
  })
  .strict();

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = await parseJsonBody(req, (data) => createCollectionSchema.parse(data));
    const slug = (body.slug || body.title)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const id = `${slug || "collection"}-${Date.now().toString(36)}`;

    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO collections (id, title, slug, subtitle, image_key, featured_on_home, span, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM collections))`,
        [id, body.title, `${slug}-${Date.now().toString(36)}`, body.subtitle, body.imageUrl, body.featuredOnHome, body.span]
      );
      for (const scoreId of body.scoreIds) {
        await client.query(
          `INSERT INTO collection_scores (collection_id, score_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [id, scoreId]
        );
      }
    });

    const collections = await listCollections();
    const created = collections.find((c) => c.id === id);
    return NextResponse.json({ collection: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err, req);
  }
}
