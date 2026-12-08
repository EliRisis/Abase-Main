/** The site's public origin. Everything absolute (canonicals, sitemap, llms.txt, OG) reads this one variable. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

/** Only the production deploy may be indexed. Preview deploys and localhost never are. */
export const IS_PRODUCTION = process.env.VERCEL_ENV === "production";

export const SITE_NAME = "Abase";
export const SITE_TAGLINE = "Strength and speed training for your position";

/** Pages that search engines may index (in production). Everything else is behind login. */
export const PUBLIC_PAGES = ["/", "/login", "/signup"] as const;

/** Sections behind login: noindex, disallowed in robots.txt. */
export const PRIVATE_PREFIXES = ["/dashboard", "/today", "/program", "/plans", "/progress", "/metrics", "/profile", "/log", "/onboarding", "/admin", "/auth", "/api"] as const;

/** For pages that must never be indexed. */
export const NO_INDEX = { index: false, follow: false } as const;
