import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { safeNext } from "./safe-next.ts";

describe("safeNext", () => {
  it("keeps same-site paths, with their query", () => {
    assert.equal(safeNext("/program"), "/program");
    assert.equal(safeNext("/program/history/abc?x=1"), "/program/history/abc?x=1");
  });
  it("falls back to Today for empty input", () => {
    assert.equal(safeNext(null), "/today");
    assert.equal(safeNext(""), "/today");
  });
  it("rejects anything that could leave the site", () => {
    for (const bad of ["//evil.com", "/\\evil.com", "@evil.com", "https://evil.com", "evil.com", "/\t/evil.com", "/\n/evil.com", "/ /evil.com", "javascript:alert(1)"]) {
      assert.equal(safeNext(bad), "/today", bad);
    }
  });
});
