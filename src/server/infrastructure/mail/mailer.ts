import nodemailer from "nodemailer";

export interface ReceiptEmailInput {
  to: string;
  customerName: string;
  orderId: string;
  totalIdr: number;
  items: { title: string; catalogNo: string; downloadUrl: string }[];
}

interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

function createSmtpTransporter() {
  const host = process.env.SMTP_HOST?.trim();
  const port = parseInt(process.env.SMTP_PORT?.trim() || "465", 10);
  const secure = process.env.SMTP_SECURE
    ? process.env.SMTP_SECURE.trim().toLowerCase() === "true"
    : port === 465;
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();

  if (!host || !user || !pass) {
    throw new Error("SMTP configuration is incomplete (SMTP_HOST, SMTP_USER, and SMTP_PASS are required).");
  }

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });
}

async function dispatchEmail(payload: EmailPayload): Promise<void> {
  const smtpUser = process.env.SMTP_USER?.trim();
  const from =
    process.env.SMTP_FROM?.trim() ||
    (smtpUser ? `Solstave <${smtpUser}>` : "");
  const replyTo = process.env.SMTP_REPLY_TO?.trim() || undefined;
  const resendKey = process.env.RESEND_API_KEY?.trim();

  if (!from) {
    throw new Error("SMTP_FROM is required to send email.");
  }

  if (resendKey) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [payload.to],
        subject: payload.subject,
        html: payload.html,
        ...(payload.text ? { text: payload.text } : {}),
        ...(replyTo ? { reply_to: replyTo } : {}),
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Resend API error (${res.status}): ${detail || res.statusText}`);
    }
    return;
  }

  const transporter = createSmtpTransporter();
  await transporter.sendMail({
    from,
    to: payload.to,
    subject: payload.subject,
    html: payload.html,
    ...(payload.text ? { text: payload.text } : {}),
    ...(replyTo ? { replyTo } : {}),
  });
}

export async function sendOrderReceiptEmail(input: ReceiptEmailInput): Promise<void> {
  const itemRows = input.items
    .map(
      (i) =>
        `<li style="margin:8px 0;"><strong>${escapeHtml(i.title)}</strong> (${escapeHtml(
          i.catalogNo
        )}) — <a href="${escapeHtml(i.downloadUrl)}">Download PDF</a></li>`
    )
    .join("");

  const html = `
    <div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#111827;">
      <h2 style="margin:0 0 8px;">Your Solstave Order ${escapeHtml(input.orderId)}</h2>
      <p style="margin:0 0 16px;color:#4b5563;">Hi ${escapeHtml(
        input.customerName
      )}, thank you for your order. Your printable PDF sheet music is ready:</p>
      <ul style="padding-left:20px;margin:0 0 16px;">${itemRows}</ul>
      <p style="margin:0;color:#4b5563;font-size:13px;">Total paid: Rp ${input.totalIdr.toLocaleString(
        "id-ID"
      )}. You can also access your scores anytime in My Library.</p>
    </div>
  `;

  await dispatchEmail({
    to: input.to,
    subject: `Solstave Order ${input.orderId} — Your PDF Sheet Music is Ready`,
    html,
  });
}

export async function sendPasswordResetEmail(input: {
  to: string;
  name: string;
  resetUrl: string;
  expiresMinutes: number;
}): Promise<void> {
  const html = `
    <div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#111827;">
      <h2 style="margin:0 0 8px;">Reset your Solstave password</h2>
      <p style="margin:0 0 16px;color:#4b5563;">Hi ${escapeHtml(
        input.name
      )}, we received a request to reset your password. Use the button below within ${
        input.expiresMinutes
      } minutes:</p>
      <p style="margin:0 0 16px;">
        <a href="${escapeHtml(
          input.resetUrl
        )}" style="display:inline-block;background:#1e3a5f;color:#ffffff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600;">Reset Password</a>
      </p>
      <p style="margin:0 0 8px;color:#4b5563;font-size:13px;">Or copy this link into your browser:</p>
      <p style="margin:0 0 16px;color:#1e3a5f;font-size:12px;word-break:break-all;">${escapeHtml(
        input.resetUrl
      )}</p>
      <p style="margin:0;color:#6b7280;font-size:12px;">If you did not request a password reset, you can safely ignore this email.</p>
    </div>
  `;

  const text = `Hi ${input.name},\n\nReset your Solstave password within ${input.expiresMinutes} minutes:\n${input.resetUrl}\n\nIf you did not request this, ignore this email.`;

  await dispatchEmail({
    to: input.to,
    subject: "Reset your Solstave password",
    text,
    html,
  });
}

export async function sendPasswordChangedNotificationEmail(input: {
  to: string;
  name: string;
}): Promise<void> {
  const html = `
    <div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#111827;">
      <h2 style="margin:0 0 8px;">Your Solstave password was changed</h2>
      <p style="margin:0 0 16px;color:#4b5563;">Hi ${escapeHtml(
        input.name
      )}, this is a confirmation that your Solstave account password was recently updated and all previous sessions were signed out.</p>
      <p style="margin:0;color:#6b7280;font-size:12px;">If you did not make this change, please reset your password immediately or contact store support.</p>
    </div>
  `;

  await dispatchEmail({
    to: input.to,
    subject: "Solstave Security Notice — Password Changed",
    text: `Hi ${input.name}, your Solstave account password was updated and all previous sessions were signed out.`,
    html,
  });
}

function escapeHtml(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
