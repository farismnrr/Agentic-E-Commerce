import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/server/infrastructure/auth/jwt";
import { query, withTransaction } from "@/server/infrastructure/postgres/db";
import { encryptSecret, validateLocalGatewayUrl } from "@/server/infrastructure/crypto/aes";
import { handleApiError, parseJsonBody } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createProviderSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    kind: z.enum(["anthropic", "openai", "compatible"]),
    baseUrl: z.string().trim().max(240).optional(),
    apiKey: z.string().trim().min(4).max(300),
  })
  .strict();

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const rows = await query<{
      id: string;
      name: string;
      kind: "anthropic" | "openai" | "compatible";
      badge: string;
      key_hint: string;
      enabled: boolean;
    }>(`SELECT id, name, kind, badge, key_hint, enabled FROM ai_providers ORDER BY created_at ASC`);

    return NextResponse.json(
      {
        providers: rows.map((p) => ({
          id: p.id,
          name: p.name,
          kind: p.kind,
          badge: p.badge,
          keyHint: p.key_hint,
          enabled: p.enabled,
        })),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return handleApiError(err, req);
  }
}

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = await parseJsonBody(req, (data) => createProviderSchema.parse(data));
    const safeUrl =
      body.kind === "compatible" ? validateLocalGatewayUrl(body.baseUrl || "") : "";
    const badge = body.kind === "compatible" ? safeUrl : "API key";
    const raw = body.apiKey;
    const keyHint = raw.length > 8 ? `${raw.slice(0, 4)}…${raw.slice(-4)}` : "…key";
    const encrypted = encryptSecret(raw);
    const id = `key-${Date.now().toString(36)}`;

    await withTransaction(async (client) => {
      await client.query(`UPDATE ai_providers SET enabled = false`);
      await client.query(
        `INSERT INTO ai_providers (id, name, kind, badge, base_url, encrypted_api_key, key_hint, enabled)
         VALUES ($1, $2, $3, $4, $5, $6, $7, true)`,
        [id, body.name, body.kind, badge, safeUrl, encrypted, keyHint]
      );
      await client.query(`UPDATE store_settings SET active_ai_provider = $1 WHERE id = 1`, [id]);
    });

    return NextResponse.json(
      {
        provider: {
          id,
          name: body.name,
          kind: body.kind,
          badge,
          keyHint,
          enabled: true,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, req);
  }
}
