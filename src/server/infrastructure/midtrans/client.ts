import crypto from "node:crypto";
import { BadGatewayError } from "@/server/domain/errors";

export interface MidtransItemInput {
  id: string;
  name: string;
  price: number;
  quantity: number;
}

export interface CreateSnapTransactionInput {
  orderId: string;
  grossAmount: number;
  customerName: string;
  customerEmail: string;
  items: MidtransItemInput[];
  isProduction: boolean;
}

export interface SnapTransactionResult {
  token: string;
  redirectUrl: string;
}

function getServerKey(): string {
  const key = process.env.MIDTRANS_SERVER_KEY?.trim();
  if (!key) throw new Error("MIDTRANS_SERVER_KEY environment variable is required");
  return key;
}

function getWebhookSignatureKey(): string {
  const signatureKey = process.env.MIDTRANS_SIGNATURE_SECRET_KEY?.trim();
  if (signatureKey) return signatureKey;
  return getServerKey();
}

function getAppBaseUrl(): string {
  const url = process.env.NEXT_PUBLIC_SERVER_URL?.trim();
  if (!url) throw new Error("NEXT_PUBLIC_SERVER_URL environment variable is required");
  return url.replace(/\/$/, "");
}

export async function createMidtransSnapTransaction(
  input: CreateSnapTransactionInput
): Promise<SnapTransactionResult> {
  const serverKey = getServerKey();
  const baseUrl = input.isProduction
    ? "https://app.midtrans.com/snap/v1/transactions"
    : "https://app.sandbox.midtrans.com/snap/v1/transactions";

  const authHeader = `Basic ${Buffer.from(`${serverKey}:`).toString("base64")}`;

  const appBaseUrl = getAppBaseUrl();

  const res = await fetch(baseUrl, {
    method: "POST",
    signal: AbortSignal.timeout(15_000),
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: authHeader,
    },
    body: JSON.stringify({
      transaction_details: {
        order_id: input.orderId,
        gross_amount: input.grossAmount,
      },
      item_details: input.items.map((item) => ({
        id: item.id,
        name: item.name.slice(0, 50),
        price: item.price,
        quantity: item.quantity,
      })),
      customer_details: {
        first_name: input.customerName.slice(0, 50),
        email: input.customerEmail,
      },
      callbacks: {
        finish: `${appBaseUrl}/library?section=orders`,
      },
    }),
  });

  const body = (await res.json().catch(() => ({}))) as {
    token?: string;
    redirect_url?: string;
    error_messages?: string[];
  };

  if (!res.ok || !body.token || !body.redirect_url) {
    throw new BadGatewayError(
      body.error_messages?.join("; ") || `Midtrans Snap returned HTTP ${res.status}`
    );
  }

  return {
    token: body.token,
    redirectUrl: body.redirect_url,
  };
}

export function verifyMidtransSignature(params: {
  orderId: string;
  statusCode: string;
  grossAmount: string;
  signatureKey: string;
}): boolean {
  const signatureSecret = getWebhookSignatureKey();
  const raw = `${params.orderId}${params.statusCode}${params.grossAmount}${signatureSecret}`;
  const expectedHex = crypto.createHash("sha512").update(raw).digest("hex");

  const expectedBuf = Buffer.from(expectedHex, "utf8");
  const actualBuf = Buffer.from(params.signatureKey.toLowerCase(), "utf8");
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export interface MidtransTransactionStatus {
  statusCode: string;
  transactionStatus: string;
  fraudStatus?: string;
  paymentType?: string;
  transactionId?: string;
}

export async function getMidtransTransactionStatus(
  orderId: string,
  isProduction: boolean
): Promise<MidtransTransactionStatus | null> {
  const serverKey = getServerKey();
  const baseUrl = isProduction
    ? "https://api.midtrans.com"
    : "https://api.sandbox.midtrans.com";
  const authHeader = `Basic ${Buffer.from(`${serverKey}:`).toString("base64")}`;

  const res = await fetch(`${baseUrl}/v2/${encodeURIComponent(orderId)}/status`, {
    method: "GET",
    signal: AbortSignal.timeout(15_000),
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: authHeader,
    },
    cache: "no-store",
  });

  const body = (await res.json().catch(() => ({}))) as {
    status_code?: string;
    status_message?: string;
    transaction_status?: string;
    fraud_status?: string;
    payment_type?: string;
    transaction_id?: string;
  };

  if (res.status === 404 || body.status_code === "404") {
    return null;
  }

  if (!res.ok || !body.transaction_status) {
    throw new BadGatewayError(
      body.status_message || `Midtrans status check failed (HTTP ${res.status})`
    );
  }

  return {
    statusCode: body.status_code ?? String(res.status),
    transactionStatus: body.transaction_status,
    fraudStatus: body.fraud_status,
    paymentType: body.payment_type,
    transactionId: body.transaction_id,
  };
}
