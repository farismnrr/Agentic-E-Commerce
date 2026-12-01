import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/server/infrastructure/auth/jwt";
import { queryOne } from "@/server/infrastructure/postgres/db";
import { getStoreSettingsRow } from "@/server/infrastructure/postgres/repositories";
import { handleApiError, parseJsonBody } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchSettingsSchema = z
  .object({
    storeName: z.string().trim().min(1).max(120).optional(),
    supportEmail: z.string().trim().email().max(160).optional(),
    signedUrlMinutes: z.number().int().min(1).max(1440).optional(),
    requireAccountCheckout: z.boolean().optional(),
    midtransProduction: z.boolean().optional(),
    midtransMerchantId: z.string().trim().max(64).optional(),
    channels: z
      .object({
        qris: z.boolean(),
        bca: z.boolean(),
        gopay: z.boolean(),
        card: z.boolean(),
      })
      .strict()
      .optional(),
    activeAiProvider: z.string().trim().max(80).nullable().optional(),
    activeAiModel: z.string().trim().max(120).nullable().optional(),
  })
  .strict();

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const row = await getStoreSettingsRow();
    return NextResponse.json(
      {
        settings: row
          ? {
              storeName: row.store_name,
              supportEmail: row.support_email,
              signedUrlMinutes: row.signed_url_minutes,
              requireAccountCheckout: row.require_account_checkout,
              midtransProduction: row.midtrans_production,
              midtransMerchantId: row.midtrans_merchant_id,
              channels: row.channels,
              activeAiProvider: row.active_ai_provider,
              activeAiModel: row.active_ai_model,
            }
          : null,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return handleApiError(err, req);
  }
}

export async function PATCH(req: Request) {
  try {
    await requireAdmin();
    const body = await parseJsonBody(req, (data) => patchSettingsSchema.parse(data));
    const row = await queryOne<{
      store_name: string;
      support_email: string;
      signed_url_minutes: number;
      require_account_checkout: boolean;
      midtrans_production: boolean;
      midtrans_merchant_id: string;
      channels: Record<string, boolean>;
      active_ai_provider: string | null;
      active_ai_model: string | null;
    }>(
      `UPDATE store_settings
       SET store_name = COALESCE($1, store_name),
           support_email = COALESCE($2, support_email),
           signed_url_minutes = COALESCE($3, signed_url_minutes),
           require_account_checkout = COALESCE($4, require_account_checkout),
           midtrans_production = COALESCE($5, midtrans_production),
           midtrans_merchant_id = COALESCE($6, midtrans_merchant_id),
           channels = COALESCE($7::jsonb, channels),
           active_ai_provider = CASE WHEN $8::boolean THEN $9 ELSE active_ai_provider END,
           active_ai_model = CASE WHEN $10::boolean THEN $11 ELSE active_ai_model END,
           updated_at = NOW()
       WHERE id = 1
       RETURNING *`,
      [
        body.storeName ?? null,
        body.supportEmail ?? null,
        body.signedUrlMinutes ?? null,
        body.requireAccountCheckout ?? null,
        body.midtransProduction ?? null,
        body.midtransMerchantId ?? null,
        body.channels ? JSON.stringify(body.channels) : null,
        body.activeAiProvider !== undefined,
        body.activeAiProvider ?? null,
        body.activeAiModel !== undefined,
        body.activeAiModel ?? null,
      ]
    );

    return NextResponse.json({
      settings: row && {
        storeName: row.store_name,
        supportEmail: row.support_email,
        signedUrlMinutes: row.signed_url_minutes,
        requireAccountCheckout: row.require_account_checkout,
        midtransProduction: row.midtrans_production,
        midtransMerchantId: row.midtrans_merchant_id,
        channels: row.channels,
        activeAiProvider: row.active_ai_provider,
        activeAiModel: row.active_ai_model,
      },
    });
  } catch (err) {
    return handleApiError(err, req);
  }
}
