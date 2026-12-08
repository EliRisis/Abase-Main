import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isSessionCookieName } from "./auth-cookie.ts";

describe("isSessionCookieName", () => {
  it("matches the session cookie and its chunks", () => {
    for (const n of ["sb-ajhddlaotvmwlpptccjd-auth-token", "sb-ajhddlaotvmwlpptccjd-auth-token.0", "sb-ajhddlaotvmwlpptccjd-auth-token.1"]) assert.ok(isSessionCookieName(n), n);
  });
  it("ignores sign-in verifier cookies and others", () => {
    for (const n of ["sb-ajhddlaotvmwlpptccjd-auth-token-code-verifier", "sb-ajhddlaotvmwlpptccjd-auth-token-flows-code-verifier", "abase-next", "theme"]) assert.ok(!isSessionCookieName(n), n);
  });
});
