import crypto from "node:crypto";
import { cookies } from "next/headers";
import {
  exportJWK,
  importPKCS8,
  importSPKI,
  jwtVerify,
  SignJWT,
  type JWK,
} from "jose";
import { ForbiddenError, UnauthorizedError } from "@/server/domain/errors";
import type { AuthUser, UserRole } from "@/server/domain/types";

export const SESSION_COOKIE_NAME = "solstave_session";
export const REFRESH_COOKIE_NAME = "solstave_refresh";
const ACCESS_TTL_SECONDS = 60 * 60 * 2; // 2 hours
const REFRESH_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 days

function getRequiredEnv(name: string): string {
  const val = process.env[name]?.trim();
  if (!val) throw new Error(`${name} environment variable is required`);
  return val;
}

function derBase64ToPem(base64Der: string, label: string): string {
  const lines = base64Der.match(/.{1,64}/g)?.join("\n") ?? base64Der;
  return `-----BEGIN ${label}-----\n${lines}\n-----END ${label}-----`;
}

async function getKeyPair() {
  const privB64 = getRequiredEnv("AUTH_JWKS_PRIVATE_KEY");
  const privPem = privB64.includes("BEGIN ")
    ? privB64
    : derBase64ToPem(privB64, "PRIVATE KEY");
  const privateKey = await importPKCS8(privPem, "ES256");

  // Derive SPKI public key via Node crypto
  const privKeyObj = crypto.createPrivateKey(privPem);
  const spkiPem = crypto
    .createPublicKey(privKeyObj)
    .export({ type: "spki", format: "pem" })
    .toString();
  const publicKey = await importSPKI(spkiPem, "ES256");

  const issuer = process.env.AUTH_ISSUER?.trim();
  if (!issuer) {
    throw new Error("AUTH_ISSUER environment variable is required");
  }

  return {
    privateKey,
    publicKey,
    kid: process.env.AUTH_JWKS_KEY_ID?.trim() || "solstave-dev-1",
    issuer,
    audience: process.env.AUTH_AUDIENCE?.trim() || "solstave-web",
  };
}

export async function getPublicJwks(): Promise<{ keys: JWK[] }> {
  const { publicKey, kid } = await getKeyPair();
  const jwk = await exportJWK(publicKey);
  return {
    keys: [
      {
        ...jwk,
        use: "sig",
        alg: "ES256",
        kid,
      },
    ],
  };
}

export function generateCodeVerifier(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function computeS256Challenge(verifier: string): string {
  return crypto.createHash("sha256").update(verifier).digest("base64url");
}

export function hashOpaqueToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

export async function signAccessToken(user: AuthUser): Promise<string> {
  const { privateKey, kid, issuer, audience } = await getKeyPair();
  return new SignJWT({
    email: user.email,
    name: user.name,
    role: user.role,
  })
    .setProtectedHeader({ alg: "ES256", kid, typ: "JWT" })
    .setSubject(user.id)
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TTL_SECONDS}s`)
    .sign(privateKey);
}

export async function verifyAccessToken(token: string): Promise<AuthUser> {
  const { publicKey, issuer, audience } = await getKeyPair();
  try {
    const { payload } = await jwtVerify(token, publicKey, {
      issuer,
      audience,
      algorithms: ["ES256"],
    });
    if (
      typeof payload.sub !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.name !== "string" ||
      (payload.role !== "customer" && payload.role !== "admin")
    ) {
      throw new UnauthorizedError("Invalid session token claims.");
    }
    return {
      id: payload.sub,
      email: payload.email,
      name: payload.name,
      role: payload.role as UserRole,
    };
  } catch (err) {
    if (err instanceof UnauthorizedError) throw err;
    throw new UnauthorizedError("Session expired or invalid.");
  }
}

export async function setSessionCookies(
  accessToken: string,
  refreshToken: string
): Promise<void> {
  const cookieStore = await cookies();
  const isSecure =
    process.env.NODE_ENV === "production" &&
    (process.env.NEXT_PUBLIC_SERVER_URL ?? "").startsWith("https://");

  cookieStore.set(SESSION_COOKIE_NAME, accessToken, {
    httpOnly: true,
    secure: isSecure,
    sameSite: "lax",
    path: "/",
    maxAge: ACCESS_TTL_SECONDS,
  });

  cookieStore.set(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure: isSecure,
    sameSite: "lax",
    path: "/api/auth",
    maxAge: REFRESH_TTL_SECONDS,
  });
}

export async function clearSessionCookies(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
  cookieStore.delete({ name: REFRESH_COOKIE_NAME, path: "/api/auth" });
  cookieStore.delete(REFRESH_COOKIE_NAME);
}

export async function getOptionalSession(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    return await verifyAccessToken(token);
  } catch {
    return null;
  }
}

export async function requireAuth(): Promise<AuthUser> {
  const user = await getOptionalSession();
  if (!user) {
    throw new UnauthorizedError("Please sign in to continue.");
  }
  return user;
}

export async function requireAdmin(): Promise<AuthUser> {
  const user = await requireAuth();
  if (user.role !== "admin") {
    throw new ForbiddenError("Administrator access is required.");
  }
  return user;
}
