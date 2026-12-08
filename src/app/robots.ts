import type { MetadataRoute } from "next";
import { IS_PRODUCTION, PRIVATE_PREFIXES, PUBLIC_PAGES, SITE_URL } from "@/lib/site";

/** Production: index the public pages only. Previews and localhost: nothing. */
export default function robots(): MetadataRoute.Robots {
  if (!IS_PRODUCTION) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: [...PUBLIC_PAGES], disallow: PRIVATE_PREFIXES.map((p) => `${p}/`).concat([...PRIVATE_PREFIXES]) },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
