import { NextResponse, type NextRequest } from "next/server";

/**
 * Optional password protection: set APP_PASSWORD (and optionally APP_USER) to require HTTP Basic auth.
 * Media files and the cron endpoint stay reachable so Instagram / Vercel Cron can fetch them.
 */
export function proxy(req: NextRequest) {
  const password = process.env.APP_PASSWORD;
  if (!password) return NextResponse.next();
  const { pathname } = req.nextUrl;
  if (/^\/api\/media\/[^/]+\/file$/.test(pathname) || pathname === "/api/cron") return NextResponse.next();

  const header = req.headers.get("authorization") ?? "";
  const [scheme, encoded] = header.split(" ");
  if (scheme === "Basic" && encoded) {
    const [user, pass] = atob(encoded).split(":");
    if (pass === password && user === (process.env.APP_USER ?? "admin")) return NextResponse.next();
  }
  return new NextResponse("Authentication required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Social Media Manager"' },
  });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
