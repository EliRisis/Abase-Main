import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import type { Database } from "@/lib/database.types";

/**
 * Server-side Supabase client for use in Server Components, Server Actions,
 * and Route Handlers. Reads/writes auth cookies via next/headers.
 *
 * Wrapped in React `cache`: during one server render the layout and the page share a single client
 * instead of each building their own. Outside a render (server actions, route handlers) `cache` is a
 * pass-through, so every call still gets a fresh client there.
 */
export const createClient = cache(async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component without a mutable cookie jar
            // (e.g. during a static render). Middleware refreshes the
            // session cookie separately, so this can be safely ignored.
          }
        },
      },
    },
  );
});

/**
 * The signed-in user, verified with Supabase Auth. Cached per server render, so the layout's check and
 * the page's check cost one Auth round trip instead of one each.
 */
export const getAuthUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

/**
 * Supabase client with no session, for public reference data (sports, positions).
 * Sends the anon key only, so a token minted a moment ago can't be rejected as
 * "issued in the future" (PGRST303) by an API clock that runs slightly behind.
 */
export function createPublicClient() {
  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}
