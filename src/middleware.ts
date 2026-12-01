import { NextResponse, type NextRequest } from "next/server";

const W3C_TRACEPARENT_RE = /^[0-9a-f]{2}-([0-9a-f]{32})-([0-9a-f]{16})-[0-9a-f]{2}$/;

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function middleware(request: NextRequest) {
  const incoming = request.headers.get("traceparent")?.trim().toLowerCase() ?? "";
  const match = W3C_TRACEPARENT_RE.exec(incoming);

  const traceId = match?.[1] && !/^0+$/.test(match[1]) ? match[1] : randomHex(16);
  const spanId = match?.[2] && !/^0+$/.test(match[2]) ? match[2] : randomHex(8);
  const traceparent = match ? incoming : `00-${traceId}-${spanId}-01`;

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
