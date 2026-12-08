import type { NextConfig } from "next";
import withBundleAnalyzer from "@next/bundle-analyzer";
import withSerwistInit from "@serwist/next";

const nextConfig: NextConfig = {
  agentRules: false,
  // The repo is public, but shipping maps would still expose the full source on the live site.
  productionBrowserSourceMaps: false,
};

const withSerwist = withSerwistInit({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV === "development",
});

// `ANALYZE=true npm run build` writes the bundle reports to .next/analyze/.
const withAnalyzer = withBundleAnalyzer({ enabled: process.env.ANALYZE === "true", openAnalyzer: false });

export default withAnalyzer(withSerwist(nextConfig));
