import { describe, it, expect, vi } from "vitest";
import { Command } from "commander";
import { registerAuth } from "./auth.js";
import type { TokenStore } from "../auth/token-store.js";

function makeProgram(deps: Parameters<typeof registerAuth>[1]) {
  const p = new Command();
  p.exitOverride();
  p.option("--pretty").option("--json").option("--token <t>");
  registerAuth(p, deps);
  return p;
}

describe("auth status", () => {
  it("reports source none and reachable false when no token", async () => {
    let out = "";
    const store: TokenStore = { get: async () => null, set: async () => {}, clear: async () => {} };
    const p = makeProgram({ stdout: (s) => (out += s), store });
    await p.parseAsync(["node", "archidekt", "auth", "status"]);
    const parsed = JSON.parse(out);
    expect(parsed.source).toBe("none");
    expect(parsed.reachable).toBe(false);
  });

  it("exits 2 when a token is present but not reachable", async () => {
    let out = "";
    const store: TokenStore = { get: async () => "badtoken", set: async () => {}, clear: async () => {} };
    const fetchFn = vi.fn(async () => ({ status: 401, text: async () => JSON.stringify({ detail: "no" }) }) as Response);
    process.exitCode = 0;
    const p = makeProgram({ stdout: (s) => (out += s), store, fetchFn });
    await p.parseAsync(["node", "archidekt", "auth", "status"]);
    const parsed = JSON.parse(out);
    expect(parsed.reachable).toBe(false);
    expect(parsed.source).toBe("keychain");
    expect(process.exitCode).toBe(2);
    process.exitCode = 0;
  });
});

describe("auth login", () => {
  it("stores the token returned by login()", async () => {
    let set = "";
    const store: TokenStore = { get: async () => null, set: async (t) => { set = t; }, clear: async () => {} };
    const fetchFn = vi.fn(async () => ({ status: 200, text: async () => JSON.stringify({ token: "TK" }) }) as Response);
    const p = makeProgram({
      store,
      fetchFn,
      stderr: () => {},
      promptCredentials: async () => ({ username: "u", password: "p" }),
    });
    await p.parseAsync(["node", "archidekt", "auth", "login"]);
    expect(set).toBe("TK");
  });
});

describe("auth logout", () => {
  it("clears the store", async () => {
    let cleared = false;
    const store: TokenStore = { get: async () => "x", set: async () => {}, clear: async () => { cleared = true; } };
    const p = makeProgram({ store, stderr: () => {} });
    await p.parseAsync(["node", "archidekt", "auth", "logout"]);
    expect(cleared).toBe(true);
  });
});
