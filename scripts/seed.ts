import fs from "node:fs";
import path from "node:path";
import { getPool } from "../src/server/infrastructure/postgres/db";
import { uploadPrivateObject, uploadPublicObject } from "../src/server/infrastructure/s3/storage";
import { embedTexts, toPgVectorLiteral } from "../src/server/infrastructure/voyage/embeddings";
import { hashPassword } from "../src/server/infrastructure/auth/password";

interface ManifestItem {
  id: string;
  catalogNo: string;
  title: string;
  composer: string;
  arranger: string;
  era: string;
  instrument: string;
  difficulty: "Beginner" | "Intermediate" | "Advanced" | "Concert";
  keySignature: string;
  tempoBpm: number;
  pages: number;
  priceIdr: number;
  collection: string;
  description: string;
  editionNotes: string;
  localPdf: string;
  localPreview: string;
}

const COLLECTIONS = [
  {
    id: "anime-piano",
    title: "Anime Piano",
    slug: "anime-piano",
    subtitle: "Concert and intermediate piano arrangements of anime openings and endings",
    imageKey: "/images/cover-piano-nocturne.webp",
    featuredOnHome: true,
    span: "md:col-span-2",
    sortOrder: 1,
  },
  {
    id: "game-soundtracks",
    title: "Game & Soundtracks",
    slug: "game-soundtracks",
    subtitle: "Expressive themes from games and animated films",
    imageKey: "/images/cover-string-quartet.webp",
    featuredOnHome: true,
    span: "md:col-span-1",
    sortOrder: 2,
  },
  {
    id: "guitar-acoustic",
    title: "Guitar & Acoustic",
    slug: "guitar-acoustic",
    subtitle: "Fingerstyle guitar transcriptions with notation and tablature",
    imageKey: "/images/cover-classical-guitar.webp",
    featuredOnHome: true,
    span: "md:col-span-1",
    sortOrder: 3,
  },
  {
    id: "beginner-practice",
    title: "Beginner & Practice",
    slug: "beginner-practice",
    subtitle: "Free starter sheet music and daily technical warmup studies",
    imageKey: "/images/cover-jazz-ensemble.webp",
    featuredOnHome: true,
    span: "md:col-span-2",
    sortOrder: 4,
  },
];

async function main() {
  const baseDir = "/tmp/solstave-seed-pdfs";
  const manifestPath = path.join(baseDir, "manifest.json");
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Seed manifest not found at ${manifestPath}`);
  }

  const items = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as ManifestItem[];
  console.log(`Seeding ${items.length} real PDF scores...`);

  // 1. Upload Page 1 previews (public) and Full PDFs (private) to MinIO
  for (const item of items) {
    const prevBuf = fs.readFileSync(path.join(baseDir, item.localPreview));
    const pdfBuf = fs.readFileSync(path.join(baseDir, item.localPdf));
    await uploadPublicObject(`previews/${item.id}-p1.png`, prevBuf, "image/png");
    await uploadPrivateObject(`scores/${item.id}.pdf`, pdfBuf, "application/pdf");
  }
  console.log("MinIO uploads complete (18 previews in public, 18 full PDFs in private).");

  // 2. Compute Voyage AI embeddings
  const texts = items.map(
    (s) => `${s.title} | ${s.composer} | ${s.era} | ${s.instrument} | ${s.difficulty} | ${s.keySignature} | ${s.description}`
  );
  const embeddings = await embedTexts(texts, "document");
  console.log(`Voyage AI embeddings generated (${embeddings.length} x ${embeddings[0]?.length} dims).`);

  const pool = getPool();
  try {
    // 3. Seed demo users
    const adminHash = await hashPassword("SolstaveAdmin!2026");
    const customerHash = await hashPassword("SolstaveUser!2026");

    await pool.query(
      `INSERT INTO users (email, name, password_hash, role)
       VALUES ($1, $2, $3, 'admin')
       ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, role = 'admin'`,
      ["owner@solstave.com", "Store Owner", adminHash]
    );

    const custRes = await pool.query<{ id: string }>(
      `INSERT INTO users (email, name, password_hash, role)
       VALUES ($1, $2, $3, 'customer')
       ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`,
      ["customer@solstave.com", "Demo Musician", customerHash]
    );
    const customerId = custRes.rows[0].id;

    // 4. Seed collections
    for (const c of COLLECTIONS) {
      await pool.query(
        `INSERT INTO collections (id, title, slug, subtitle, image_key, featured_on_home, span, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (id) DO UPDATE SET
           title = EXCLUDED.title,
           slug = EXCLUDED.slug,
           subtitle = EXCLUDED.subtitle,
           image_key = EXCLUDED.image_key,
           featured_on_home = EXCLUDED.featured_on_home,
           span = EXCLUDED.span,
           sort_order = EXCLUDED.sort_order`,
        [c.id, c.title, c.slug, c.subtitle, c.imageKey, c.featuredOnHome, c.span, c.sortOrder]
      );
    }

    // 5. Seed scores + collection_scores
    for (let i = 0; i < items.length; i++) {
      const s = items[i];
      const vec = toPgVectorLiteral(embeddings[i]);
      await pool.query(
        `INSERT INTO scores (
           id, catalog_no, title, composer, arranger, era, instrument, difficulty,
           key_signature, tempo_bpm, pages, price_idr, is_free, description, edition_notes,
           preview_image_key, private_pdf_key, embedding
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18::vector)
         ON CONFLICT (id) DO UPDATE SET
           catalog_no = EXCLUDED.catalog_no,
           title = EXCLUDED.title,
           composer = EXCLUDED.composer,
           arranger = EXCLUDED.arranger,
           era = EXCLUDED.era,
           instrument = EXCLUDED.instrument,
           difficulty = EXCLUDED.difficulty,
           key_signature = EXCLUDED.key_signature,
           tempo_bpm = EXCLUDED.tempo_bpm,
           pages = EXCLUDED.pages,
           price_idr = EXCLUDED.price_idr,
           is_free = EXCLUDED.is_free,
           description = EXCLUDED.description,
           edition_notes = EXCLUDED.edition_notes,
           preview_image_key = EXCLUDED.preview_image_key,
           private_pdf_key = EXCLUDED.private_pdf_key,
           embedding = EXCLUDED.embedding,
           updated_at = NOW()`,
        [
          s.id,
          s.catalogNo,
          s.title,
          s.composer,
          s.arranger,
          s.era,
          s.instrument,
          s.difficulty,
          s.keySignature,
          s.tempoBpm,
          s.pages,
          s.priceIdr,
          s.priceIdr === 0,
          s.description,
          s.editionNotes,
          `previews/${s.id}-p1.png`,
          `scores/${s.id}.pdf`,
          vec,
        ]
      );

      await pool.query(
        `INSERT INTO collection_scores (collection_id, score_id)
         VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [s.collection, s.id]
      );
    }

    // 6. Seed coupons
    await pool.query(
      `INSERT INTO coupons (code, discount_percent, active, usage_count, description)
       VALUES
         ('WELCOME15', 15, true, 12, '15% welcome discount for new musicians'),
         ('STUDENT20', 20, true, 24, '20% student practice discount')
       ON CONFLICT (code) DO NOTHING`
    );

    // 7. Seed store_settings
    await pool.query(
      `INSERT INTO store_settings (
         id, store_name, support_email, signed_url_minutes, require_account_checkout,
         midtrans_production, midtrans_merchant_id, active_ai_provider, active_ai_model
       ) VALUES (1, 'Solstave Digital Sheet Music', 'editions@solstave.com', 15, true, false, $1, 'plan:chatgpt', 'gpt-6.2-sol')
       ON CONFLICT (id) DO NOTHING`,
      [process.env.MIDTRANS_MERCHANT_ID || "G391804390"]
    );

    // 8. Seed sample settled order + entitlement for customer@solstave.com
    await pool.query(
      `INSERT INTO orders (id, user_id, total_idr, status, payment_method, midtrans_tx_id, settled_at)
       VALUES ('SL-2026-8801', $1, 65000, 'Settled', 'QRIS', 'MT-8801-QR', NOW() - INTERVAL '2 days')
       ON CONFLICT (id) DO NOTHING`,
      [customerId]
    );
    await pool.query(
      `INSERT INTO order_items (order_id, score_id, title, catalog_no, license_tier, price_idr)
       SELECT 'SL-2026-8801', 'unravel-tokyo-ghoul-full', 'Unravel (Tokyo Ghoul OP) — Full Concert', 'SL-2001', 'personal', 65000
       WHERE NOT EXISTS (SELECT 1 FROM order_items WHERE order_id = 'SL-2026-8801')`
    );
    await pool.query(
      `INSERT INTO entitlements (user_id, score_id, order_id)
       VALUES ($1, 'unravel-tokyo-ghoul-full', 'SL-2026-8801')
       ON CONFLICT (user_id, score_id) DO NOTHING`,
      [customerId]
    );
    await pool.query(
      `INSERT INTO saved_scores (user_id, score_id)
       VALUES ($1, 'river-flows-in-you-guitar'), ($1, 'kigeki-spy-x-family-full')
       ON CONFLICT DO NOTHING`,
      [customerId]
    );

    const counts = await pool.query(`
      SELECT
        (SELECT count(*)::int FROM scores) AS scores,
        (SELECT count(*)::int FROM scores WHERE embedding IS NOT NULL) AS embedded,
        (SELECT count(*)::int FROM scores WHERE is_free = true) AS free_scores,
        (SELECT count(*)::int FROM collections) AS collections,
        (SELECT count(*)::int FROM users) AS users
    `);
    console.log("SEED_SUMMARY:", counts.rows[0]);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("SEED_FAILED:", err);
  process.exit(1);
});
