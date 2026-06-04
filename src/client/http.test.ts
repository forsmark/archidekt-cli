import { describe, it, expect, vi } from "vitest";
import { createHttpClient } from "./http.js";
import { ArchidektError } from "../errors.js";

function res(status: number, body: unknown, asText = false) {
  return {
    status,
    text: async () => (asText ? String(body) : JSON.stringify(body)),
  } as Response;
}

describe("createHttpClient", () => {
  it("GETs a path and returns parsed JSON, no auth header when no token", async () => {
    const fetchFn = vi.fn(async () => res(200, { id: 1 }));
    const http = createHttpClient({ fetchFn: fetchFn as unknown as typeof fetch });
    const data = await http.request({ method: "GET", path: "/decks/1/" });
    expect(data).toEqual({ id: 1 });
    const [, init] = fetchFn.mock.calls[0];
    expect((init as RequestInit).headers).not.toHaveProperty("authorization");
  });

  it("adds the Authorization header when a token is present", async () => {
    const fetchFn = vi.fn(async () => res(200, {}));
    const http = createHttpClient({ token: "tok", fetchFn: fetchFn as unknown as typeof fetch });
    await http.request({ method: "GET", path: "/x/" });
    const [, init] = fetchFn.mock.calls[0];
    expect((init as RequestInit).headers).toMatchObject({ authorization: "Bearer tok" });
  });

  it("appends query params, skipping undefined", async () => {
    const fetchFn = vi.fn(async () => res(200, {}));
    const http = createHttpClient({ fetchFn: fetchFn as unknown as typeof fetch });
    await http.request({ method: "GET", path: "/cards/v2/", query: { name: "island", page: undefined } });
    const url = fetchFn.mock.calls[0][0] as string;
    expect(url).toContain("name=island");
    expect(url).not.toContain("page=");
  });

  it("maps 401 -> AUTH_INVALID", async () => {
    const fetchFn = vi.fn(async () => res(401, { detail: "no" }));
    const http = createHttpClient({ fetchFn: fetchFn as unknown as typeof fetch });
    await expect(http.request({ method: "GET", path: "/x/" })).rejects.toMatchObject({ code: "AUTH_INVALID" });
  });

  it("maps 404 -> NOT_FOUND", async () => {
    const fetchFn = vi.fn(async () => res(404, {}));
    const http = createHttpClient({ fetchFn: fetchFn as unknown as typeof fetch });
    await expect(http.request({ method: "GET", path: "/x/" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("maps 400 -> VALIDATION", async () => {
    const fetchFn = vi.fn(async () => res(400, { username: ["required"] }));
    const http = createHttpClient({ fetchFn: fetchFn as unknown as typeof fetch });
    await expect(http.request({ method: "POST", path: "/x/", body: {} })).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("detects the Client Unavailable fallback as SCHEMA", async () => {
    const fetchFn = vi.fn(async () => res(200, "Client Unavailable: You are requesting client routes", true));
    const http = createHttpClient({ fetchFn: fetchFn as unknown as typeof fetch });
    await expect(http.request({ method: "GET", path: "/cards/" })).rejects.toMatchObject({ code: "SCHEMA" });
  });

  it("retries 5xx then throws HTTP", async () => {
    const fetchFn = vi.fn(async () => res(503, {}));
    const http = createHttpClient({
      fetchFn: fetchFn as unknown as typeof fetch,
      retry: 1,
      retryDelayMs: 1,
    });
    await expect(http.request({ method: "GET", path: "/x/" })).rejects.toMatchObject({ code: "HTTP" });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("wraps fetch failure as NETWORK", async () => {
    const fetchFn = vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    });
    const http = createHttpClient({ fetchFn: fetchFn as unknown as typeof fetch, retry: 0 });
    await expect(http.request({ method: "GET", path: "/x/" })).rejects.toMatchObject({ code: "NETWORK" });
  });
});
