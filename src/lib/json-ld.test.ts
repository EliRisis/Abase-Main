import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { homeJsonLd, jsonLdScript } from "./json-ld.ts";

describe("homeJsonLd", () => {
  it("serializes to valid JSON with the three nodes", () => {
    const parsed = JSON.parse(jsonLdScript(homeJsonLd()));
    assert.equal(parsed["@context"], "https://schema.org");
    assert.deepEqual(parsed["@graph"].map((n: { "@type": string }) => n["@type"]), ["Organization", "WebSite", "WebApplication"]);
  });
  it("never emits a raw <", () => {
    assert.ok(!jsonLdScript({ x: "</script>" }).includes("<"));
  });
});
