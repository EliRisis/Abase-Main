import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { BrandMark } from "./brand-icon";

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_ALT = "Abase: Lift inside. Run outside. Weekly training for your sport and position.";

/** Barlow Condensed ExtraBold, when the TTF is in the repo; otherwise the renderer's default sans. */
async function displayFont() {
  try {
    const data = await readFile(join(process.cwd(), "src/assets/fonts/BarlowCondensed-ExtraBold.ttf"));
    return [{ name: "Barlow Condensed", data, weight: 800 as const, style: "normal" as const }];
  } catch {
    return undefined;
  }
}

/** The social card: brand mark, the home page headline with "Run outside." in volt, and the wordmark. */
export async function ogImage() {
  const fonts = await displayFont();
  const family = fonts ? "Barlow Condensed" : "sans-serif";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#0a0b09", padding: 80, fontFamily: family }}>
        <BrandMark size={96} inset={0.16} radius={20} />
        <div style={{ display: "flex", flexDirection: "column", fontSize: 128, fontWeight: 800, lineHeight: 0.95, textTransform: "uppercase", letterSpacing: -1 }}>
          <span style={{ color: "#f4f5ef" }}>Lift inside.</span>
          <span style={{ color: "#c8ff2e" }}>Run outside.</span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", color: "#9a9d92", fontSize: 32 }}>
          <span style={{ color: "#f4f5ef", fontSize: 48, fontWeight: 800, letterSpacing: 2 }}>abase</span>
          <span>Weekly training for your sport and position</span>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts },
  );
}
