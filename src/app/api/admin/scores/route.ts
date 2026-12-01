import { NextResponse } from "next/server";
import { PDFDocument } from "pdf-lib";
import { z } from "zod";
import { BadRequestError } from "@/server/domain/errors";
import { requireAdmin } from "@/server/infrastructure/auth/jwt";
import { queryOne } from "@/server/infrastructure/postgres/db";
import { uploadPrivateObject } from "@/server/infrastructure/s3/storage";
import { embedTexts, toPgVectorLiteral } from "@/server/infrastructure/voyage/embeddings";
import { getScoreById } from "@/server/infrastructure/postgres/repositories";
import { handleApiError } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_PDF_BYTES = 25 * 1024 * 1024; // 25 MB

const createScoreSchema = z.object({
  title: z.string().trim().min(1).max(160),
  composer: z.string().trim().min(1).max(120),
  arranger: z.string().trim().max(120).default("Solstave Edition"),
  era: z.string().trim().max(80).default("Contemporary"),
  instrument: z.string().trim().min(1).max(80),
  difficulty: z.enum(["Beginner", "Intermediate", "Advanced", "Concert"]),
  keySignature: z.string().trim().min(1).max(40),
  tempoBpm: z.coerce.number().int().min(30).max(260),
  pages: z.coerce.number().int().min(1).max(500),
  priceIdr: z.coerce.number().int().min(0).max(10_000_000),
  description: z.string().trim().min(1).max(2000),
  editionNotes: z.string().trim().max(2000).default("Printable PDF edition."),
});

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const form = await req.formData();

    const parsed = createScoreSchema.parse({
      title: form.get("title"),
      composer: form.get("composer"),
      arranger: form.get("arranger") || "Solstave Edition",
      era: form.get("era") || "Contemporary",
      instrument: form.get("instrument"),
      difficulty: form.get("difficulty"),
      keySignature: form.get("keySignature"),
      tempoBpm: form.get("tempoBpm"),
      pages: form.get("pages"),
      priceIdr: form.get("priceIdr"),
      description: form.get("description"),
      editionNotes: form.get("editionNotes") || "Printable PDF edition.",
    });

    const pdfEntry = form.get("pdf");
    if (!(pdfEntry instanceof File) || pdfEntry.size === 0) {
      throw new BadRequestError("A master PDF file is required.");
    }
    if (pdfEntry.size > MAX_PDF_BYTES) {
      throw new BadRequestError("PDF file must be 25 MB or smaller.");
    }

    const pdfBuffer = Buffer.from(await pdfEntry.arrayBuffer());
    if (pdfBuffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
      throw new BadRequestError("Uploaded file is not a valid PDF document.");
    }

    const pdfDoc = await PDFDocument.load(pdfBuffer);
    const actualPages = pdfDoc.getPageCount();

    const slugBase = parsed.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40);
    const id = `${slugBase || "score"}-${Date.now().toString(36)}`;
    const countRow = await queryOne<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM scores`);
    const catalogNo = `SL-${5000 + (countRow?.cnt ?? 0) + 1}`;
    const privatePdfKey = `scores/${id}.pdf`;

    await uploadPrivateObject(privatePdfKey, pdfBuffer, "application/pdf");

    const [embedding] = await embedTexts(
      [
        `${parsed.title} | ${parsed.composer} | ${parsed.era} | ${parsed.instrument} | ${parsed.difficulty} | ${parsed.keySignature} | ${parsed.description}`,
      ],
      "document"
    );

    await queryOne(
      `INSERT INTO scores (
         id, catalog_no, title, composer, arranger, era, instrument, difficulty,
         key_signature, tempo_bpm, pages, price_idr, is_free, description, edition_notes,
         preview_image_key, private_pdf_key, embedding
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18::vector)
       RETURNING id`,
      [
        id,
        catalogNo,
        parsed.title,
        parsed.composer,
        parsed.arranger,
        parsed.era,
        parsed.instrument,
        parsed.difficulty,
        parsed.keySignature,
        parsed.tempoBpm,
        actualPages || parsed.pages,
        parsed.priceIdr,
        parsed.priceIdr === 0,
        parsed.description,
        parsed.editionNotes,
        "previews/gurenge-beginner-p1.png",
        privatePdfKey,
        toPgVectorLiteral(embedding),
      ]
    );

    const score = await getScoreById(id);
    return NextResponse.json({ score }, { status: 201 });
  } catch (err) {
    return handleApiError(err, req);
  }
}
