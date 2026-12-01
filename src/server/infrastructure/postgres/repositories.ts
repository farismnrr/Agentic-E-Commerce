import type { PoolClient } from "pg";
import { query, queryOne } from "@/server/infrastructure/postgres/db";
import type { CollectionDTO, OrderDTO, ScoreDTO } from "@/server/domain/types";

interface ScoreRow {
  id: string;
  catalog_no: string;
  title: string;
  composer: string;
  arranger: string;
  era: string;
  instrument: string;
  difficulty: ScoreDTO["difficulty"];
  key_signature: string;
  tempo_bpm: number;
  pages: number;
  price_idr: number;
  is_free: boolean;
  description: string;
  edition_notes: string;
  preview_image_key: string;
  collection_ids: string[] | null;
  sim?: number | string | null;
}

function mapScoreRow(
  r: ScoreRow,
  ownedSet?: Set<string>,
  savedSet?: Set<string>
): ScoreDTO {
  return {
    id: r.id,
    catalogNo: r.catalog_no,
    title: r.title,
    composer: r.composer,
    arranger: r.arranger,
    era: r.era,
    instrument: r.instrument,
    difficulty: r.difficulty,
    keySignature: r.key_signature,
    tempoBpm: r.tempo_bpm,
    pages: r.pages,
    priceIdr: r.price_idr,
    isFree: r.is_free,
    description: r.description,
    editionNotes: r.edition_notes,
    previewImageUrl: `/api/scores/${encodeURIComponent(r.id)}/preview`,
    collectionIds: r.collection_ids ?? [],
    isOwned: ownedSet ? ownedSet.has(r.id) : undefined,
    isSaved: savedSet ? savedSet.has(r.id) : undefined,
    ...(r.sim !== undefined && r.sim !== null ? { similarity: Number(r.sim) } : {}),
  };
}

export async function listScores(params: {
  instrument?: string;
  instrumentLike?: string;
  difficulty?: string;
  collection?: string;
  priceType?: "all" | "free" | "paid";
  maxPriceIdr?: number;
  sort?: "featured" | "price-asc" | "price-desc";
  keyword?: string;
  queryVectorLiteral?: string;
  userId?: string;
}): Promise<ScoreDTO[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];

  if (params.instrument && params.instrument !== "All") {
    values.push(params.instrument);
    conditions.push(`s.instrument = $${values.length}`);
  } else if (params.instrumentLike) {
    values.push(`%${params.instrumentLike}%`);
    conditions.push(`s.instrument ILIKE $${values.length}`);
  }
  if (params.difficulty && params.difficulty !== "All") {
    values.push(params.difficulty);
    conditions.push(`s.difficulty = $${values.length}`);
  }
  if (params.collection && params.collection !== "All") {
    values.push(params.collection);
    conditions.push(
      `EXISTS (SELECT 1 FROM collection_scores cs2 WHERE cs2.score_id = s.id AND cs2.collection_id = $${values.length})`
    );
  }
  if (params.priceType === "free") {
    conditions.push(`s.is_free = true`);
  } else if (params.priceType === "paid") {
    conditions.push(`s.is_free = false`);
  }
  if (params.maxPriceIdr !== undefined) {
    values.push(params.maxPriceIdr);
    conditions.push(`s.price_idr <= $${values.length}`);
  }

  let orderClause = "ORDER BY s.catalog_no ASC";
  let rankSelect = "";
  if (params.queryVectorLiteral) {
    values.push(params.queryVectorLiteral);
    const vecParam = `$${values.length}::vector`;
    rankSelect = `, (1 - (s.embedding <=> ${vecParam})) AS sim`;
    if (params.keyword) {
      values.push(`%${params.keyword}%`);
      const kwParam = `$${values.length}`;
      orderClause = `ORDER BY ((CASE WHEN (s.title ILIKE ${kwParam} OR s.composer ILIKE ${kwParam} OR s.instrument ILIKE ${kwParam}) THEN 0.35 ELSE 0 END) + COALESCE(1 - (s.embedding <=> ${vecParam}), 0)) DESC`;
    } else {
      orderClause = `ORDER BY (s.embedding <=> ${vecParam}) ASC`;
    }
  } else if (params.keyword) {
    values.push(`%${params.keyword}%`);
    const kwParam = `$${values.length}`;
    conditions.push(
      `(s.title ILIKE ${kwParam} OR s.composer ILIKE ${kwParam} OR s.instrument ILIKE ${kwParam} OR s.era ILIKE ${kwParam} OR s.description ILIKE ${kwParam})`
    );
  }

  if (params.sort === "price-asc") orderClause = "ORDER BY s.price_idr ASC, s.catalog_no ASC";
  if (params.sort === "price-desc") orderClause = "ORDER BY s.price_idr DESC, s.catalog_no ASC";

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const sql = `
    SELECT
      s.id, s.catalog_no, s.title, s.composer, s.arranger, s.era, s.instrument,
      s.difficulty, s.key_signature, s.tempo_bpm, s.pages, s.price_idr, s.is_free,
      s.description, s.edition_notes, s.preview_image_key,
      ARRAY_REMOVE(ARRAY_AGG(cs.collection_id), NULL) AS collection_ids
      ${rankSelect}
    FROM scores s
    LEFT JOIN collection_scores cs ON cs.score_id = s.id
    ${whereSql}
    GROUP BY s.id
    ${orderClause}
  `;

  const rows = await query<ScoreRow>(sql, values);

  let ownedSet: Set<string> | undefined;
  let savedSet: Set<string> | undefined;
  if (params.userId) {
    const [ownedRows, savedRows] = await Promise.all([
      query<{ score_id: string }>(
        `SELECT score_id FROM entitlements WHERE user_id = $1 AND revoked_at IS NULL`,
        [params.userId]
      ),
      query<{ score_id: string }>(`SELECT score_id FROM saved_scores WHERE user_id = $1`, [
        params.userId,
      ]),
    ]);
    ownedSet = new Set(ownedRows.map((r) => r.score_id));
    savedSet = new Set(savedRows.map((r) => r.score_id));
  }

  return rows.map((r) => mapScoreRow(r, ownedSet, savedSet));
}

export async function getScoreById(id: string, userId?: string): Promise<ScoreDTO | null> {
  const row = await queryOne<ScoreRow>(
    `SELECT
       s.id, s.catalog_no, s.title, s.composer, s.arranger, s.era, s.instrument,
       s.difficulty, s.key_signature, s.tempo_bpm, s.pages, s.price_idr, s.is_free,
       s.description, s.edition_notes, s.preview_image_key,
       ARRAY_REMOVE(ARRAY_AGG(cs.collection_id), NULL) AS collection_ids
     FROM scores s
     LEFT JOIN collection_scores cs ON cs.score_id = s.id
     WHERE s.id = $1
     GROUP BY s.id`,
    [id]
  );
  if (!row) return null;

  let ownedSet: Set<string> | undefined;
  let savedSet: Set<string> | undefined;
  if (userId) {
    const [ent, sav] = await Promise.all([
      queryOne<{ score_id: string }>(
        `SELECT score_id FROM entitlements WHERE user_id = $1 AND score_id = $2 AND revoked_at IS NULL`,
        [userId, id]
      ),
      queryOne<{ score_id: string }>(
        `SELECT score_id FROM saved_scores WHERE user_id = $1 AND score_id = $2`,
        [userId, id]
      ),
    ]);
    ownedSet = new Set(ent ? [ent.score_id] : []);
    savedSet = new Set(sav ? [sav.score_id] : []);
  }

  return mapScoreRow(row, ownedSet, savedSet);
}

export async function listCollections(featuredOnly = false): Promise<CollectionDTO[]> {
  const where = featuredOnly ? "WHERE c.featured_on_home = true" : "";
  const rows = await query<{
    id: string;
    title: string;
    slug: string;
    subtitle: string;
    image_key: string;
    featured_on_home: boolean;
    span: "md:col-span-2" | "md:col-span-1";
    sort_order: number;
    score_ids: string[] | null;
  }>(
    `SELECT
       c.id, c.title, c.slug, c.subtitle, c.image_key, c.featured_on_home, c.span, c.sort_order,
       ARRAY_REMOVE(ARRAY_AGG(cs.score_id), NULL) AS score_ids
     FROM collections c
     LEFT JOIN collection_scores cs ON cs.collection_id = c.id
     ${where}
     GROUP BY c.id
     ORDER BY c.sort_order ASC, c.created_at ASC`
  );

  return rows.map((r) => {
    const scoreIds = r.score_ids ?? [];
    const imageUrl = r.image_key.startsWith("/")
      ? r.image_key
      : `/api/collections/${encodeURIComponent(r.id)}/cover`;
    return {
      id: r.id,
      title: r.title,
      slug: r.slug,
      subtitle: r.subtitle,
      imageUrl,
      featuredOnHome: r.featured_on_home,
      span: r.span,
      sortOrder: r.sort_order,
      scoreIds,
      scoreCount: scoreIds.length,
    };
  });
}

export async function listOrders(userId?: string): Promise<OrderDTO[]> {
  const where = userId ? "WHERE o.user_id = $1" : "";
  const params = userId ? [userId] : [];
  const rows = await query<{
    id: string;
    user_id: string;
    customer_name: string;
    customer_email: string;
    created_at: Date;
    total_idr: number;
    discount_idr: number;
    coupon_code: string | null;
    status: OrderDTO["status"];
    payment_method: string;
    midtrans_tx_id: string | null;
    midtrans_snap_token: string | null;
    midtrans_redirect_url: string | null;
    items: OrderDTO["items"] | null;
  }>(
    `SELECT
       o.id, o.user_id, u.name AS customer_name, u.email AS customer_email,
       o.created_at, o.total_idr, o.discount_idr, o.coupon_code, o.status,
       o.payment_method, o.midtrans_tx_id, o.midtrans_snap_token, o.midtrans_redirect_url,
       COALESCE(
         JSON_AGG(
           JSON_BUILD_OBJECT(
             'scoreId', oi.score_id,
             'title', oi.title,
             'catalogNo', oi.catalog_no,
             'license', oi.license_tier,
             'priceIdr', oi.price_idr
           )
         ) FILTER (WHERE oi.id IS NOT NULL),
         '[]'::json
       ) AS items
     FROM orders o
     JOIN users u ON u.id = o.user_id
     LEFT JOIN order_items oi ON oi.order_id = o.id
     ${where}
     GROUP BY o.id, u.name, u.email
     ORDER BY o.created_at DESC`,
    params
  );

  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    customerName: r.customer_name,
    customerEmail: r.customer_email,
    date: new Date(r.created_at).toISOString().slice(0, 10),
    totalIdr: r.total_idr,
    discountIdr: r.discount_idr,
    couponCode: r.coupon_code,
    status: r.status,
    paymentMethod: r.payment_method,
    midtransTxId: r.midtrans_tx_id,
    snapToken: r.status === "Pending" ? r.midtrans_snap_token : null,
    redirectUrl: r.status === "Pending" ? r.midtrans_redirect_url : null,
    items: r.items ?? [],
  }));
}

export async function getStoreSettingsRow(client?: PoolClient) {
  const sql = `SELECT * FROM store_settings WHERE id = 1`;
  if (client) {
    const res = await client.query(sql);
    return res.rows[0] ?? null;
  }
  return queryOne<{
    id: number;
    store_name: string;
    support_email: string;
    signed_url_minutes: number;
    require_account_checkout: boolean;
    midtrans_production: boolean;
    midtrans_merchant_id: string;
    channels: Record<string, boolean>;
    active_ai_provider: string | null;
    active_ai_model: string | null;
  }>(sql);
}
