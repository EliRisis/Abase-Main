import { NextResponse, type NextRequest } from "next/server";
import { isSessionCookieName } from "@/lib/auth-cookie";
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

  // Cookie presence is only a fast path: the layouts (which run getUser()) do the real check.
  const hasSupabaseCookie = request.cookies
    .getAll()
    .some((c) => isSessionCookieName(c.name));

  // The home page is static; a signed-in athlete goes straight to Today.
  if (pathname === "/" && hasSupabaseCookie) {
    return NextResponse.redirect(new URL("/today", request.url));
  }

  if (!isPrivatePath(pathname)) {
    return response;
  }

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
    "/((?!_next/static|_next/image|favicon.ico|icons|manifest.webmanifest|sw.js|robots.txt|sitemap.xml|llms.txt).*)",
  ],
};
