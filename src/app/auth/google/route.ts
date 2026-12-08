import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { NEXT_COOKIE, safeNext } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";

// Starts Google sign-in on the server, so the login and signup pages don't ship the Supabase client.
// The PKCE verifier goes into a cookie here, and /auth/callback reads it when Google sends them back.
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const jar = await cookies();

  // Remember where they were headed (same-site paths only); /auth/callback reads it.
  const next = searchParams.get("next");
  if (next) jar.set(NEXT_COOKIE, safeNext(next), { path: "/", maxAge: 600, sameSite: "lax", httpOnly: true });
  else jar.delete(NEXT_COOKIE);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${origin}/auth/callback` },
  });
  if (error || !data.url) return NextResponse.redirect(`${origin}/auth/error`);
  return NextResponse.redirect(data.url);
}
