import { NextResponse } from "next/server";
import { handleApiError } from "@/server/infrastructure/http/rfc9457";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const rawIssuer = process.env.AUTH_ISSUER?.trim();
    if (!rawIssuer) {
      throw new Error("AUTH_ISSUER environment variable is required");
    }
    const issuer = rawIssuer.replace(/\/+$/, "");

    return NextResponse.json({
      issuer,
      jwks_uri: `${issuer}/.well-known/jwks.json`,
      token_endpoint: `${issuer}/api/auth/login`,
      userinfo_endpoint: `${issuer}/api/auth/me`,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      id_token_signing_alg_values_supported: ["ES256"],
    });
  } catch (err) {
    return handleApiError(err, req);
  }
}
