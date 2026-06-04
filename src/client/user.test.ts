import { describe, it, expect, vi } from "vitest";
import { userClient } from "./user.js";
import type { HttpClient } from "./http.js";

describe("userClient", () => {
  it("info() fetches the current user", async () => {
    const calls: any[] = [];
    const http: HttpClient = { request: vi.fn(async (req) => (calls.push(req), { id: 1, username: "me" })) };
    const r = await userClient.info(http);
    expect(r.username).toBe("me");
    expect(calls[0]).toMatchObject({ method: "GET", path: "/users/me/" });
  });

  it("byName() fetches a named user", async () => {
    const calls: any[] = [];
    const http: HttpClient = { request: vi.fn(async (req) => (calls.push(req), { id: 2, username: "bob" })) };
    const r = await userClient.byName(http, "bob");
    expect(r.username).toBe("bob");
    expect(calls[0]).toMatchObject({ method: "GET", path: "/users/bob/" });
  });
});
