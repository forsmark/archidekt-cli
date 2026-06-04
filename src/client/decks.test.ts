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

import { decks as decksW } from "./decks.js";

describe("decks.create", () => {
  it("POSTs the body to /decks/", async () => {
    const calls: any[] = [];
    const http = { request: async (req: any) => (calls.push(req), { id: 42, name: "New" }) } as any;
    const r = await decksW.create(http, { name: "New", deckFormat: 3, private: false });
    expect(r.id).toBe(42);
    expect(calls[0]).toMatchObject({ method: "POST", path: "/decks/", body: { name: "New", deckFormat: 3, private: false } });
  });
});

describe("decks.update", () => {
  it("PATCHes /decks/{id}/", async () => {
    const calls: any[] = [];
    const http = { request: async (req: any) => (calls.push(req), { id: 42, name: "Renamed" }) } as any;
    await decksW.update(http, "42", { name: "Renamed" });
    expect(calls[0]).toMatchObject({ method: "PATCH", path: "/decks/42/", body: { name: "Renamed" } });
  });
});

describe("decks.remove", () => {
  it("DELETEs /decks/{id}/ and returns a confirmation", async () => {
    const calls: any[] = [];
    const http = { request: async (req: any) => (calls.push(req), null) } as any;
    const r = await decksW.remove(http, "42");
    expect(r).toEqual({ deleted: "42" });
    expect(calls[0]).toMatchObject({ method: "DELETE", path: "/decks/42/" });
  });
});
