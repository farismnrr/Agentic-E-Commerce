import crypto from "node:crypto";
import {
  BadRequestError,
  ConflictError,
  UnauthorizedError,
} from "@/server/domain/errors";
import type { AuthUser, UserRole } from "@/server/domain/types";
import { query, queryOne, withTransaction } from "@/server/infrastructure/postgres/db";
import { hashPassword, verifyPassword } from "@/server/infrastructure/auth/password";
import {
  clearSessionCookies,
  computeS256Challenge,
  generateCodeVerifier,
  hashOpaqueToken,
  setSessionCookies,
  signAccessToken,
} from "@/server/infrastructure/auth/jwt";
import {
  sendPasswordChangedNotificationEmail,
  sendPasswordResetEmail,
} from "@/server/infrastructure/mail/mailer";

async function issuePkceSessionForUser(user: AuthUser): Promise<AuthUser> {
  const verifier = generateCodeVerifier();
  const challenge = computeS256Challenge(verifier);
  const authCode = crypto.randomBytes(32).toString("base64url");
  const authCodeHash = hashOpaqueToken(authCode);
  const rawRefresh = crypto.randomBytes(48).toString("base64url");
  const refreshHash = hashOpaqueToken(rawRefresh);
  const serverUrl = process.env.NEXT_PUBLIC_SERVER_URL?.trim();
  if (!serverUrl) {
    throw new Error("NEXT_PUBLIC_SERVER_URL environment variable is required");
  }
  const redirectUri = `${serverUrl.replace(/\/+$/, "")}/api/auth/callback`;

  await withTransaction(async (client) => {
    // 1. Issue PKCE authorization code
    await client.query(
      `INSERT INTO oauth_codes (code_hash, user_id, code_challenge, code_challenge_method, redirect_uri, expires_at)
       VALUES ($1, $2, $3, 'S256', $4, NOW() + INTERVAL '5 minutes')`,
      [authCodeHash, user.id, challenge, redirectUri]
    );

    // 2. Verify PKCE S256 challenge atomically & mark code used
    const computed = computeS256Challenge(verifier);
    const codeRow = await client.query<{ user_id: string }>(
      `UPDATE oauth_codes
       SET used_at = NOW()
       WHERE code_hash = $1
         AND code_challenge = $2
         AND redirect_uri = $3
         AND used_at IS NULL
         AND expires_at > NOW()
       RETURNING user_id`,
      [authCodeHash, computed, redirectUri]
    );
    if (codeRow.rows.length !== 1) {
      throw new UnauthorizedError("PKCE verification failed.");
    }

    // 3. Persist hashed refresh token
    await client.query(
      `INSERT INTO refresh_tokens (token_hash, user_id, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '14 days')`,
      [refreshHash, user.id]
    );
  });

  const accessToken = await signAccessToken(user);
  await setSessionCookies(accessToken, rawRefresh);
  return user;
}

export async function registerCustomer(params: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthUser> {
  const email = params.email.trim().toLowerCase();
  const existing = await queryOne<{ id: string }>(`SELECT id FROM users WHERE email = $1`, [
    email,
  ]);
  if (existing) {
    throw new ConflictError("An account with this email already exists.", "email_taken");
  }

  const passwordHash = await hashPassword(params.password);
  const inserted = await queryOne<{
    id: string;
    email: string;
    name: string;
    role: UserRole;
  }>(
    `INSERT INTO users (email, name, password_hash, role)
     VALUES ($1, $2, $3, 'customer')
     RETURNING id, email, name, role`,
    [email, params.name.trim(), passwordHash]
  );

  if (!inserted) {
    throw new Error("Failed to create user record.");
  }

  return issuePkceSessionForUser(inserted);
}

export async function loginWithPassword(params: {
  email: string;
  password: string;
}): Promise<AuthUser> {
  const email = params.email.trim().toLowerCase();
  const row = await queryOne<{
    id: string;
    email: string;
    name: string;
    password_hash: string;
    role: UserRole;
  }>(`SELECT id, email, name, password_hash, role FROM users WHERE email = $1`, [email]);

  if (!row) {
    throw new UnauthorizedError("Invalid email or password.", "invalid_credentials");
  }

  const valid = await verifyPassword(params.password, row.password_hash);
  if (!valid) {
    throw new UnauthorizedError("Invalid email or password.", "invalid_credentials");
  }

  return issuePkceSessionForUser({
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
  });
}

export async function rotateRefreshSession(rawRefreshToken: string): Promise<AuthUser> {
  const tokenHash = hashOpaqueToken(rawRefreshToken);
  const nextRawRefresh = crypto.randomBytes(48).toString("base64url");
  const nextRefreshHash = hashOpaqueToken(nextRawRefresh);

  const user = await withTransaction(async (client) => {
    const res = await client.query<{
      user_id: string;
      email: string;
      name: string;
      role: UserRole;
    }>(
      `UPDATE refresh_tokens rt
       SET revoked_at = NOW()
       FROM users u
       WHERE rt.user_id = u.id
         AND rt.token_hash = $1
         AND rt.revoked_at IS NULL
         AND rt.expires_at > NOW()
       RETURNING u.id AS user_id, u.email, u.name, u.role`,
      [tokenHash]
    );

    const row = res.rows[0];
    if (!row) {
      throw new UnauthorizedError("Refresh token is expired or revoked.");
    }

    await client.query(
      `INSERT INTO refresh_tokens (token_hash, user_id, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '14 days')`,
      [nextRefreshHash, row.user_id]
    );

    return {
      id: row.user_id,
      email: row.email,
      name: row.name,
      role: row.role,
    };
  });

  const accessToken = await signAccessToken(user);
  await setSessionCookies(accessToken, nextRawRefresh);
  return user;
}

export async function revokeRefreshToken(rawRefreshToken: string | undefined): Promise<void> {
  if (!rawRefreshToken) return;
  const tokenHash = hashOpaqueToken(rawRefreshToken);
  await query(`UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1`, [tokenHash]);
}

const PASSWORD_RESET_TTL_MINUTES = 30;

export async function changePassword(params: {
  userId: string;
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  const row = await queryOne<{
    id: string;
    email: string;
    name: string;
    role: UserRole;
    password_hash: string;
  }>(`SELECT id, email, name, role, password_hash FROM users WHERE id = $1`, [params.userId]);

  if (!row) {
    throw new UnauthorizedError("Account was not found.");
  }

  const valid = await verifyPassword(params.currentPassword, row.password_hash);
  if (!valid) {
    throw new UnauthorizedError("Current password is incorrect.");
  }

  if (params.currentPassword === params.newPassword) {
    throw new BadRequestError("New password must be different from your current password.");
  }

  const nextHash = await hashPassword(params.newPassword);
  await withTransaction(async (client) => {
    await client.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [nextHash, row.id]);
    await client.query(
      `UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
      [row.id]
    );
    await client.query(
      `UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL`,
      [row.id]
    );
  });

  await issuePkceSessionForUser({
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
  });

  try {
    await sendPasswordChangedNotificationEmail({ to: row.email, name: row.name });
  } catch (err) {
    console.error("[Auth] Failed to send password changed email:", err instanceof Error ? err.message : err);
  }
}

export async function requestPasswordReset(emailInput: string): Promise<void> {
  const email = emailInput.trim().toLowerCase();
  const user = await queryOne<{ id: string; email: string; name: string }>(
    `SELECT id, email, name FROM users WHERE email = $1`,
    [email]
  );

  // Silent return on unknown email to prevent user enumeration (OWASP Forgot Password Cheat Sheet)
  if (!user) return;

  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashOpaqueToken(rawToken);

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL`,
      [user.id]
    );
    await client.query(
      `INSERT INTO password_reset_tokens (token_hash, user_id, expires_at)
       VALUES ($1, $2, NOW() + ($3 || ' minutes')::interval)`,
      [tokenHash, user.id, String(PASSWORD_RESET_TTL_MINUTES)]
    );
  });

  const rawBaseUrl = process.env.NEXT_PUBLIC_SERVER_URL?.trim();
  if (!rawBaseUrl) {
    throw new Error("NEXT_PUBLIC_SERVER_URL environment variable is required");
  }
  const baseUrl = rawBaseUrl.replace(/\/$/, "");
  const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;

  await sendPasswordResetEmail({
    to: user.email,
    name: user.name,
    resetUrl,
    expiresMinutes: PASSWORD_RESET_TTL_MINUTES,
  });
}

export async function confirmPasswordReset(params: {
  token: string;
  newPassword: string;
}): Promise<void> {
  const tokenHash = hashOpaqueToken(params.token.trim());
  const nextHash = await hashPassword(params.newPassword);

  const user = await withTransaction(async (client) => {
    const tokenRes = await client.query<{ user_id: string }>(
      `UPDATE password_reset_tokens
       SET used_at = NOW()
       WHERE token_hash = $1
         AND used_at IS NULL
         AND expires_at > NOW()
       RETURNING user_id`,
      [tokenHash]
    );
    const consumed = tokenRes.rows[0];
    if (!consumed) {
      throw new BadRequestError("This password reset link is invalid or has expired.");
    }

    const userRes = await client.query<{ email: string; name: string }>(
      `UPDATE users SET password_hash = $1 WHERE id = $2 RETURNING email, name`,
      [nextHash, consumed.user_id]
    );
    await client.query(
      `UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
      [consumed.user_id]
    );
    await client.query(
      `UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL`,
      [consumed.user_id]
    );
    return userRes.rows[0];
  });

  await clearSessionCookies();

  if (user) {
    try {
      await sendPasswordChangedNotificationEmail({ to: user.email, name: user.name });
    } catch (err) {
      console.error("[Auth] Failed to send password changed email:", err instanceof Error ? err.message : err);
    }
  }
}
