import { NextResponse, type NextRequest } from "next/server";

const W3C_TRACEPARENT_RE = /^[0-9a-f]{2}-([0-9a-f]{32})-([0-9a-f]{16})-[0-9a-f]{2}$/;
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Enforces Same-Origin / Sec-Fetch-Site CSRF defense-in-depth for browser
 * state-mutating API calls while exempting server-to-server webhook endpoints.
 */
export function validateCsrfOrigin(request: NextRequest): boolean {
  const pathname = request.nextUrl.pathname;
  if (!pathname.startsWith("/api/") || !MUTATING_METHODS.has(request.method.toUpperCase())) {
    return true;
  }

  if (
    pathname === "/api/midtrans/notification" ||
    pathname.startsWith("/api/automation/")
  ) {
    return true;
  }

  const secFetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (secFetchSite === "cross-site") {
    return false;
  }

  const origin = request.headers.get("origin")?.trim();
  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      const allowedHosts = new Set<string>([
        request.nextUrl.host.toLowerCase(),
      ]);
      const hostHeader = request.headers.get("host")?.trim().toLowerCase();
      if (hostHeader) allowedHosts.add(hostHeader);

      const forwardedHost = request.headers
        .get("x-forwarded-host")
        ?.split(",")[0]
        ?.trim()
        .toLowerCase();
      if (forwardedHost) allowedHosts.add(forwardedHost);

      const configuredUrl = process.env.NEXT_PUBLIC_SERVER_URL?.trim();
      if (configuredUrl) {
        allowedHosts.add(new URL(configuredUrl).host.toLowerCase());
      }

      if (!allowedHosts.has(originHost)) {
        return false;
      }
    } catch {
      return false;
    }
  }

  return true;
}

export function middleware(request: NextRequest) {
  const incoming = request.headers.get("traceparent")?.trim().toLowerCase() ?? "";
  const match = W3C_TRACEPARENT_RE.exec(incoming);

  const traceId = match?.[1] && !/^0+$/.test(match[1]) ? match[1] : randomHex(16);
  const spanId = match?.[2] && !/^0+$/.test(match[2]) ? match[2] : randomHex(8);
  const traceparent = match ? incoming : `00-${traceId}-${spanId}-01`;

  if (!validateCsrfOrigin(request)) {
    return NextResponse.json(
      {
        type: "https://solstave.com/problems/csrf_origin_rejected",
        title: "Forbidden",
        status: 403,
        detail: "Cross-site state-mutating request rejected.",
        instance: request.nextUrl.pathname,
        traceId,
      },
      {
        status: 403,
        headers: {
          "Content-Type": "application/problem+json",
          "Cache-Control": "no-store",
          "X-Trace-Id": traceId,
          traceparent,
        },
      }
    );
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("traceparent", traceparent);
  requestHeaders.set("x-trace-id", traceId);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  response.headers.set("traceparent", traceparent);
  response.headers.set("x-trace-id", traceId);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.png|images/).*)"],
};
