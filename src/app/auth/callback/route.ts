import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { NEXT_COOKIE, safeNext } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";

// Handles both the Google OAuth redirect and Supabase's PKCE email
// confirmation links, which both land here with a `?code=` param.
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  // `next` arrives in the URL (email links) or in a short-lived cookie (Google sign-in). Same-site paths only.
  const jar = await cookies();
  const next = safeNext(searchParams.get("next") ?? jar.get(NEXT_COOKIE)?.value);
  jar.delete(NEXT_COOKIE);

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
    // Signed up on the phone, opened the email on the computer: Supabase has already confirmed the address (it only sends
    // a code after that), but only the browser that signed up can turn the code into a session. So: confirmed, now log in.
    if (searchParams.get("from") === "email") return NextResponse.redirect(`${origin}/login?confirmed=1`);
  }

  return NextResponse.redirect(`${origin}/auth/error`);
}
