import { NextResponse, type NextRequest } from "next/server";

/**
 * API protection for a local-first app:
 *  - Only loopback hosts may call the API (unless GRADEOS_ALLOW_REMOTE=1).
 *  - Every API request must carry the `x-gradeos` header. Cross-site pages
 *    cannot add custom headers without a CORS preflight, which we never grant,
 *    so this blocks CSRF from other websites.
 *  - Mutating requests must come from the same origin.
 */
const LOOPBACK = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

export function middleware(req: NextRequest) {
  // Hosted website: there is no server-side storage or sign-in browser. Grade data never reaches the server.
  if (process.env.NEXT_PUBLIC_GRADEOS_HOSTED === "1") {
    return NextResponse.json({ error: "Not available on the hosted version of GradeOS." }, { status: 404 });
  }
  const host = req.headers.get("host") ?? "";
  if (process.env.GRADEOS_ALLOW_REMOTE !== "1" && !LOOPBACK.test(host)) {
    return NextResponse.json({ error: "GradeOS API is only available on this computer." }, { status: 403 });
  }
  const isTemplate = req.nextUrl.pathname.startsWith("/api/templates/");
  if (!isTemplate && req.headers.get("x-gradeos") !== "1") {
    return NextResponse.json({ error: "Missing client header." }, { status: 403 });
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    const origin = req.headers.get("origin");
    if (origin) {
      try {
        if (new URL(origin).host !== host) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
      } catch {
        return NextResponse.json({ error: "Bad origin." }, { status: 403 });
      }
    }
  }
  const res = NextResponse.next();
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export const config = { matcher: ["/api/:path*"] };
