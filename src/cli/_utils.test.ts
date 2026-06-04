import { describe, it, expect, vi } from "vitest";
import { Command } from "commander";
import { runWithHttp } from "./_utils.js";
import type { TokenStore } from "../auth/token-store.js";

const emptyStore: TokenStore = { get: async () => null, set: async () => {}, clear: async () => {} };

function program(): Command {
  const p = new Command();
  p.option("--pretty").option("--json").option("--token <t>").option("--timeout <ms>");
  p.parse(["node", "archidekt"]);
  return p;
}

describe("runWithHttp", () => {
  it("runs unauthenticated when requireAuth is false", async () => {
    let out = "";
    const fetchFn = vi.fn(async () => ({ status: 200, text: async () => JSON.stringify({ ok: 1 }) }) as Response);
    await runWithHttp(
      { program: program(), tag: "t", deps: { stdout: (s) => (out += s), fetchFn, store: emptyStore }, requireAuth: false },
      (http) => http.request({ method: "GET", path: "/x/" }),
    );
    expect(JSON.parse(out)).toEqual({ ok: 1 });
  });

  it("emits AUTH_MISSING (no fetch) when requireAuth and no token", async () => {
    let err = "";
    const fetchFn = vi.fn();
    process.exitCode = 0;
    await runWithHttp(
      { program: program(), tag: "t", deps: { stderr: (s) => (err += s), fetchFn, store: emptyStore }, requireAuth: true },
      async () => ({}),
    );
    expect(JSON.parse(err).error.code).toBe("AUTH_MISSING");
    expect(fetchFn).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(2);
    process.exitCode = 0;
  });
});
