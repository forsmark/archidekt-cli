import { describe, it, expect, vi } from "vitest";
import { decks } from "./decks.js";
import type { HttpClient } from "./http.js";

function httpReturning(payload: unknown) {
  const calls: any[] = [];
  const http: HttpClient = {
    request: vi.fn(async (req) => {
      calls.push(req);
      return payload;
    }),
  };
  return { http, calls };
}

describe("decks.get", () => {
  it("fetches a deck by id", async () => {
    const { http, calls } = httpReturning({ id: 1, name: "Test", categories: [], cards: [] });
    const r = await decks.get(http, "1");
    expect(r.name).toBe("Test");
    expect(calls[0]).toMatchObject({ method: "GET", path: "/decks/1/" });
  });
});

describe("decks.search", () => {
  it("hits /decks/v3/ with filters mapped to params", async () => {
    const { http, calls } = httpReturning({ count: 0, next: null, results: [] });
    await decks.search(http, { owner: "bob", format: 3, colors: "WU", orderBy: "-createdAt", pageSize: 5 });
    expect(calls[0]).toMatchObject({
      method: "GET",
      path: "/decks/v3/",
      query: { owner: "bob", formats: 3, colors: "WU", orderBy: "-createdAt", pageSize: 5 },
    });
  });
});
