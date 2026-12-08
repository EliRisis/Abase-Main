import { SITE_NAME, SITE_TAGLINE, SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

/** Plain-text summary for language models (llmstxt.org). */
export function GET() {
  const body = `# ${SITE_NAME}

> ${SITE_TAGLINE}. Abase builds a weekly program for an athlete's sport and position, split into weight room, field and conditioning, and recovery sessions, and logs every set, rep, sprint time and distance.

## Pages

- [Home](${SITE_URL}/): what Abase does and who it is for
- [Create an account](${SITE_URL}/signup): sign up with email or Google
- [Log in](${SITE_URL}/login): for existing athletes

## Notes

- Everything past sign-in (programs, logs, progress) is private to each athlete and not indexed.
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
