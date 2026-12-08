import { type NextRequest, NextResponse } from "next/server";
import { updateSupabaseSession } from "@/lib/supabase/proxy";
import { isSupabaseConfigured } from "@/lib/config";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/beneficiary",
  "/verifier",
  "/admin",
  "/invitations",
];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isSupabaseConfigured()) {
    return updateSupabaseSession(request);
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

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
