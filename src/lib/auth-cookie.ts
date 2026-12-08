/**
 * The Supabase session cookie: `sb-<ref>-auth-token`, or `.0`, `.1`... when it is split into chunks.
 * Not the `-code-verifier` cookies a half-finished Google sign-in leaves behind.
 * A fast "probably signed in" hint only; layouts call getUser() for the real check.
 */
export const isSessionCookieName = (name: string) => /^sb-[a-z0-9]+-auth-token(\.\d+)?$/.test(name);
