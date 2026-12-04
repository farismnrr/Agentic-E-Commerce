import { getPool, getValidatedDbSchema } from "../src/server/infrastructure/postgres/db";
import {
  generateDeterministicMockEmbedding,
  toPgVectorLiteral,
} from "../src/server/infrastructure/voyage/embeddings";
import { hashPassword } from "../src/server/infrastructure/auth/password";

const DEMO_COLLECTIONS = [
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

const DEMO_SCORES = [
  {
    id: "unravel-tokyo-ghoul-full",
    catalogNo: "SL-2001",
    title: "Unravel (Tokyo Ghoul OP) — Full Concert",
    composer: "TK from Ling tosite sigure",
    arranger: "Solstave Editions",
    era: "Anime",
    instrument: "Solo Piano",
    difficulty: "Concert",
    keySignature: "G minor",
    tempoBpm: 132,
    pages: 8,
    priceIdr: 65000,
    collection: "anime-piano",
    description:
      "Virtuosic concert piano transcription with sweeping arpeggios and dramatic octave climaxes.",
    editionNotes: "Includes pedaling markings and fingering suggestions.",
    previewImageKey: "/images/cover-piano-nocturne.webp",
  },
  {
    id: "kigeki-spy-x-family-full",
    catalogNo: "SL-2002",
    title: "Kigeki / Comedy (Spy x Family ED)",
    composer: "Gen Hoshino",
    arranger: "Solstave Editions",
    era: "Anime",
    instrument: "Jazz Piano",
    difficulty: "Intermediate",
    keySignature: "F major",
    tempoBpm: 108,
    pages: 5,
    priceIdr: 45000,
    collection: "anime-piano",
    description:
      "Warm, groovy jazz piano arrangement capturing the laid-back neo-soul chord voicings.",
    editionNotes: "Swing eighth-note feel with chord symbols above the staff.",
    previewImageKey: "/images/cover-jazz-ensemble.webp",
  },
  {
    id: "river-flows-in-you-guitar",
    catalogNo: "SL-3001",
    title: "River Flows in You — Fingerstyle Guitar",
    composer: "Yiruma",
    arranger: "Solstave Editions",
    era: "Contemporary",
    instrument: "Classical Guitar",
    difficulty: "Intermediate",
    keySignature: "A major",
    tempoBpm: 76,
    pages: 4,
    priceIdr: 40000,
    collection: "guitar-acoustic",
    description:
      "Expressive fingerstyle guitar transcription with standard notation and TAB.",
    editionNotes: "Capo 2 optional; standard tuning EADGBE.",
    previewImageKey: "/images/cover-classical-guitar.webp",
  },
  {
    id: "clair-de-lune-piano-starter",
    catalogNo: "SL-1001",
    title: "Clair de Lune — Beginner Adaptation",
    composer: "Claude Debussy",
    arranger: "Solstave Editions",
    era: "Classical",
    instrument: "Solo Piano",
    difficulty: "Beginner",
    keySignature: "C major",
    tempoBpm: 66,
    pages: 3,
    priceIdr: 0,
    collection: "beginner-practice",
    description:
      "Accessible C major beginner piano edition preserving the lyrical phrasing of Debussy.",
    editionNotes: "Free starter edition with finger numbers for every phrase.",
    previewImageKey: "/images/cover-piano-nocturne.webp",
  },
  {
    id: "gymnopedie-no1-piano",
    catalogNo: "SL-1002",
    title: "Gymnopédie No. 1",
    composer: "Erik Satie",
    arranger: "Urtext Edition",
    era: "Classical",
    instrument: "Solo Piano",
    difficulty: "Beginner",
    keySignature: "D major",
    tempoBpm: 72,
    pages: 3,
    priceIdr: 29000,
    collection: "beginner-practice",
    description:
      "Gentle, meditative solo piano classic ideal for building tone control and rubato.",
    editionNotes: "Clean urtext engraving with dynamics and phrasing.",
    previewImageKey: "/images/cover-piano-nocturne.webp",
  },
  {
    id: "zanarkand-final-fantasy-piano",
    catalogNo: "SL-2003",
    title: "To Zanarkand (Final Fantasy X)",
    composer: "Nobuo Uematsu",
    arranger: "Solstave Editions",
    era: "Game",
    instrument: "Solo Piano",
    difficulty: "Intermediate",
    keySignature: "E minor",
    tempoBpm: 84,
    pages: 4,
    priceIdr: 48000,
    collection: "game-soundtracks",
    description:
      "Nostalgic game soundtrack piano solo with singing inner voices and gentle arpeggios.",
    editionNotes: "Faithful to the original piano collections recording.",
    previewImageKey: "/images/cover-string-quartet.webp",
  },
  {
    id: "autumn-leaves-jazz-piano",
    catalogNo: "SL-4001",
    title: "Autumn Leaves — Jazz Trio Voicings",
    composer: "Joseph Kosma",
    arranger: "Solstave Editions",
    era: "Jazz",
    instrument: "Jazz Piano",
    difficulty: "Advanced",
    keySignature: "G minor",
    tempoBpm: 124,
    pages: 6,
    priceIdr: 55000,
    collection: "beginner-practice",
    description:
      "Advanced jazz piano arrangement featuring rootless left-hand voicings and solo chorus.",
    editionNotes: "Includes chord symbols and walking-bass transcription cues.",
    previewImageKey: "/images/cover-jazz-ensemble.webp",
  },
  {
    id: "merry-go-round-of-life-violin",
    catalogNo: "SL-5001",
    title: "Merry-Go-Round of Life (Howl's Moving Castle)",
    composer: "Joe Hisaishi",
    arranger: "Solstave Editions",
    era: "Anime",
    instrument: "Violin",
    difficulty: "Intermediate",
    keySignature: "G minor",
    tempoBpm: 140,
    pages: 5,
    priceIdr: 49000,
    collection: "game-soundtracks",
    description:
      "Sweeping waltz arrangement for solo violin with expressive bowings and dynamics.",
    editionNotes: "Formatted for page-turn convenience.",
    previewImageKey: "/images/cover-string-quartet.webp",
  },
] as const;

async function main() {
  const schema = getValidatedDbSchema();
  const pool = getPool();

  try {
    if (schema && schema !== "public") {
      await pool.query(`SET search_path TO "${schema}", public`);
    }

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

    for (const c of DEMO_COLLECTIONS) {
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

    for (const s of DEMO_SCORES) {
      const text = `${s.title} | ${s.composer} | ${s.era} | ${s.instrument} | ${s.difficulty} | ${s.keySignature} | ${s.description}`;
      const vec = toPgVectorLiteral(generateDeterministicMockEmbedding(text, 1024));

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
          s.previewImageKey,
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

    await pool.query(
      `INSERT INTO coupons (code, discount_percent, active, usage_count, description)
       VALUES
         ('WELCOME15', 15, true, 12, '15% welcome discount for new musicians'),
         ('STUDENT20', 20, true, 24, '20% student practice discount')
       ON CONFLICT (code) DO NOTHING`
    );

    await pool.query(
      `INSERT INTO store_settings (
         id, store_name, support_email, signed_url_minutes, require_account_checkout,
         midtrans_production, midtrans_merchant_id, active_ai_provider, active_ai_model
       ) VALUES (1, 'Solstave Digital Sheet Music', 'editions@solstave.com', 15, true, false, $1, 'mock', 'solstave-mock-agent-v1')
       ON CONFLICT (id) DO NOTHING`,
      [process.env.MIDTRANS_MERCHANT_ID || "G391804390"]
    );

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
        current_schema() AS schema_name,
        (SELECT count(*)::int FROM scores) AS scores,
        (SELECT count(*)::int FROM scores WHERE embedding IS NOT NULL) AS embedded,
        (SELECT count(*)::int FROM collections) AS collections,
        (SELECT count(*)::int FROM users) AS users
    `);
    console.log("DEMO_SEED_SUMMARY:", counts.rows[0]);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("DEMO_SEED_FAILED:", err);
  process.exit(1);
});
