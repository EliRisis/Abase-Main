import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

// Sections that need a signed-in athlete. Everything else (the three public pages, auth routes,
// static files, and URLs that don't exist) passes through, so a made-up URL shows the real 404
// instead of a login form.
const PRIVATE_PREFIXES = ["/dashboard", "/today", "/program", "/plans", "/progress", "/metrics", "/profile", "/log", "/onboarding", "/admin"];

function isPrivatePath(pathname: string) {
  return PRIVATE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export async function proxy(request: NextRequest) {
  const response = await updateSession(request);
  const { pathname } = request.nextUrl;

  if (!isPrivatePath(pathname)) {
    return response;
  }

  // updateSession has already refreshed cookies onto `response`; check auth
  // via the cookie presence is unreliable, so re-derive from the response's
  // own Supabase client would be redundant here. Instead we rely on layouts
  // deeper in the tree (which run getUser()) for the authoritative check,
  // and only use this as a fast-path redirect for obviously signed-out
  // requests to protected sections.
  const hasSupabaseCookie = request.cookies
    .getAll()
    .some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"));

  if (!hasSupabaseCookie) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", pathname + request.nextUrl.search);
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icons|manifest.webmanifest|sw.js).*)",
  ],
};
