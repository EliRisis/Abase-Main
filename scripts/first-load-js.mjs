// First Load JS per route, computed from a `next build --webpack` output (Next 16 no longer prints it).
// Method (same as docs/baseline-2026-11.md): gzip size of every client chunk listed in the route's
// page_client-reference-manifest.js, plus the shared root chunks and polyfills from build-manifest.json.
// Usage: node scripts/first-load-js.mjs            (table)
//        node scripts/first-load-js.mjs --json     (route -> kB)
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const NEXT = ".next";
const build = JSON.parse(readFileSync(join(NEXT, "build-manifest.json"), "utf8"));
const shared = new Set([...build.rootMainFiles, ...build.polyfillFiles]);

const sizes = new Map();
const gz = (file) => {
  if (!sizes.has(file)) sizes.set(file, gzipSync(readFileSync(join(NEXT, decodeURIComponent(file)))).length);
  return sizes.get(file);
};
const kb = (n) => (n / 1000).toFixed(1);

function* manifests(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* manifests(p);
    else if (name === "page_client-reference-manifest.js") yield p;
  }
}

const rows = [];
for (const file of manifests(join(NEXT, "server", "app"))) {
  globalThis.__RSC_MANIFEST = {};
  new Function(readFileSync(file, "utf8"))();
  const [route, m] = Object.entries(globalThis.__RSC_MANIFEST)[0];
  const files = new Set(shared);
  for (const mod of Object.values(m.clientModules)) {
    for (const c of mod.chunks) if (typeof c === "string" && c.endsWith(".js")) files.add(c);
  }
  const total = [...files].reduce((sum, f) => sum + gz(f), 0);
  rows.push([route.replace(/\/page$/, "") || "/", total]);
}
rows.sort((a, b) => b[1] - a[1]);

if (process.argv.includes("--json")) {
  console.log(JSON.stringify(Object.fromEntries(rows.map(([r, n]) => [r, +kb(n)])), null, 2));
} else {
  console.log(`shared (all routes): ${kb([...shared].reduce((s, f) => s + gz(f), 0))} kB gzip`);
  console.log("| Route | First Load JS (gzip) |\n|---|---|");
  for (const [r, n] of rows) console.log(`| ${r} | ${kb(n)} kB |`);
}
