import { contentSecurityPolicy } from "@/lib/security/csp";
import { type NextRequest, NextResponse } from "next/server";
import { updateSupabaseSession } from "@/lib/supabase/proxy";
import { isSupabaseConfigured } from "@/lib/config";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/beneficiary",
  "/verifier",
  "/admin",
  "/invitations",
  "/delegated",
];

export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = contentSecurityPolicy(nonce);
  // The Supabase cookie refresh path rebuilds its response from this request.
  request.headers.set("x-nonce", nonce);
  request.headers.set("Content-Security-Policy", policy);
  const response = await routeRequest(request);
  response.headers.set("Content-Security-Policy", policy);
  if (request.nextUrl.pathname.startsWith("/emergency-card/")) {
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return response;
}

async function routeRequest(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isSupabaseConfigured()) {
    return updateSupabaseSession(request);
  }

  // Return the missing route before the loading boundary streams a 200.
  if (pathname === "/demo-estate") {
    return NextResponse.rewrite(new URL("/404", request.url), { status: 404, request: { headers: request.headers } });
  }

  const isProtected = PROTECTED_PREFIXES.some((prefix) =>
    pathname === prefix || pathname.startsWith(prefix + "/")
  );
  if (isProtected) {
    const hasSessionCookie = Boolean(request.cookies.get("de_session")?.value);
    if (!hasSessionCookie) {
      const loginUrl = new URL(pathname === "/admin" || pathname.startsWith("/admin/") ? "/admin-login" : "/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next({ request: { headers: request.headers } });
}

export const config = {
  matcher: [
    "/((?!_next/|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
