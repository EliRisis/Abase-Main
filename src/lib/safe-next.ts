/** Where to send someone after they sign in, when no (usable) `next` was given. */
export const DEFAULT_AFTER_LOGIN = "/today";

/** Cookie that carries `next` across the Google OAuth round trip (the redirect URL stays fixed). */
export const NEXT_COOKIE = "abase-next";

/**
 * Only same-site paths are allowed after login. `next` comes from the URL, so `//evil.com`,
 * `/\evil.com`, `@evil.com`, `https://evil.com` and anything with whitespace or control characters
 * (browsers strip tabs and newlines, turning `/\t/evil.com` into `//evil.com`) fall back to Today.
 */
export function safeNext(value: string | null | undefined): string {
  if (!value) return DEFAULT_AFTER_LOGIN;
  if (!value.startsWith("/")) return DEFAULT_AFTER_LOGIN;
  if (value.startsWith("//") || value.startsWith("/\\")) return DEFAULT_AFTER_LOGIN;
  if (/[\s\u0000-\u001f\u007f\\]/.test(value)) return DEFAULT_AFTER_LOGIN;
  return value;
}
