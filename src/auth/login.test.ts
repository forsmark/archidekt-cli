import { describe, it, expect, vi } from "vitest";
import { login } from "./login.js";
import { ArchidektError } from "../errors.js";

function res(status: number, body: unknown) {
  return { status, text: async () => JSON.stringify(body) } as Response;
}

describe("login", () => {
  it("returns the token from a successful login", async () => {
    const fetchFn = vi.fn(async () => res(200, { token: "secret-tok" }));
    const tok = await login({ username: "u", password: "p", fetchFn: fetchFn as unknown as typeof fetch });
    expect(tok).toBe("secret-tok");
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toContain("/rest-auth/login/");
    expect((init as RequestInit).method).toBe("POST");
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({ username: "u", password: "p" });
  });

  it("throws AUTH_INVALID on 400 bad credentials", async () => {
    const fetchFn = vi.fn(async () => res(400, { non_field_errors: ["Unable to log in"] }));
    await expect(
      login({ username: "u", password: "x", fetchFn: fetchFn as unknown as typeof fetch }),
    ).rejects.toMatchObject({ code: "AUTH_INVALID" });
  });

  it("throws SCHEMA when the token field is absent", async () => {
    const fetchFn = vi.fn(async () => res(200, { nope: 1 }));
    await expect(
      login({ username: "u", password: "p", fetchFn: fetchFn as unknown as typeof fetch }),
    ).rejects.toBeInstanceOf(ArchidektError);
  });
});
