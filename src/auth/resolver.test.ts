import { describe, it, expect } from "vitest";
import { resolveToken } from "./resolver.js";
import type { TokenStore } from "./token-store.js";

const store = (val: string | null): TokenStore => ({
  get: async () => val,
  set: async () => {},
  clear: async () => {},
});

describe("resolveToken", () => {
  it("prefers the flag", async () => {
    expect(await resolveToken({ flag: "F", env: { ARCHIDEKT_TOKEN: "E" }, store: store("K") })).toEqual({
      token: "F",
      source: "flag",
    });
  });

  it("falls back to env", async () => {
    expect(await resolveToken({ env: { ARCHIDEKT_TOKEN: "E" }, store: store("K") })).toEqual({
      token: "E",
      source: "env",
    });
  });

  it("falls back to keychain", async () => {
    expect(await resolveToken({ env: {}, store: store("K") })).toEqual({ token: "K", source: "keychain" });
  });

  it("returns none when nothing resolves", async () => {
    expect(await resolveToken({ env: {}, store: store(null) })).toEqual({ token: null, source: "none" });
  });
});
