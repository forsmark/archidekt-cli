import { describe, it, expect, vi } from "vitest";
import { createTokenStore, type Exec } from "./token-store.js";

function fakeExec(impl: Partial<Record<string, () => { stdout: string; stderr: string; code: number }>>): Exec {
  return vi.fn(async (cmd, args) => {
    const key = `${cmd} ${args[0]}`;
    const fn = impl[key];
    return fn ? fn() : { stdout: "", stderr: "", code: 1 };
  });
}

describe("token-store (linux)", () => {
  it("get returns the looked-up token", async () => {
    const exec = fakeExec({ "secret-tool lookup": () => ({ stdout: "abc\n", stderr: "", code: 0 }) });
    const store = createTokenStore({ platform: "linux", exec });
    expect(await store.get()).toBe("abc");
  });

  it("get returns null when not found", async () => {
    const exec = fakeExec({ "secret-tool lookup": () => ({ stdout: "", stderr: "", code: 1 }) });
    const store = createTokenStore({ platform: "linux", exec });
    expect(await store.get()).toBeNull();
  });

  it("set passes the token to secret-tool store", async () => {
    const exec = fakeExec({ "secret-tool store": () => ({ stdout: "", stderr: "", code: 0 }) });
    const store = createTokenStore({ platform: "linux", exec });
    await expect(store.set("tok")).resolves.toBeUndefined();
  });
});

describe("token-store (darwin)", () => {
  it("get reads via security find-generic-password", async () => {
    const exec = fakeExec({ "security find-generic-password": () => ({ stdout: "tok\n", stderr: "", code: 0 }) });
    const store = createTokenStore({ platform: "darwin", exec });
    expect(await store.get()).toBe("tok");
  });
});
