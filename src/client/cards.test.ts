import { describe, it, expect, vi } from "vitest";
import { cards } from "./cards.js";
import type { HttpClient } from "./http.js";

function httpReturning(payload: unknown): { http: HttpClient; calls: any[] } {
  const calls: any[] = [];
  const http: HttpClient = {
    request: vi.fn(async (req) => {
      calls.push(req);
      return payload;
    }),
  };
  return { http, calls };
}

describe("cards.search", () => {
  it("hits /cards/v2/ with name + pageSize and parses the envelope", async () => {
    const { http, calls } = httpReturning({
      count: 1,
      next: null,
      results: [{ id: 9, displayName: "Island", rarity: "common" }],
    });
    const r = await cards.search(http, { name: "island", pageSize: 1 });
    expect(r.results[0].displayName).toBe("Island");
    expect(calls[0]).toMatchObject({ method: "GET", path: "/cards/v2/", query: { name: "island", pageSize: 1 } });
  });
});

describe("cards.get", () => {
  it("fetches a single card by id", async () => {
    const { http, calls } = httpReturning({ id: 9, displayName: "Island" });
    const r = await cards.get(http, "9");
    expect(r.displayName).toBe("Island");
    expect(calls[0]).toMatchObject({ method: "GET", path: "/cards/v2/9/" });
  });
});
