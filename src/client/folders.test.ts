import { describe, it, expect } from "vitest";
import { folders } from "./folders.js";

function http(payload: unknown) {
  const calls: any[] = [];
  return { http: { request: async (req: any) => (calls.push(req), payload) } as any, calls };
}

describe("folders", () => {
  it("list hits /decks/folders/", async () => {
    const { http: h, calls } = http({ count: 0, next: null, results: [] });
    await folders.list(h);
    expect(calls[0]).toMatchObject({ method: "GET", path: "/decks/folders/" });
  });
  it("get hits /decks/folders/{id}/", async () => {
    const { http: h, calls } = http({ id: 5, name: "F" });
    const r = await folders.get(h, "5");
    expect(r.name).toBe("F");
    expect(calls[0]).toMatchObject({ method: "GET", path: "/decks/folders/5/" });
  });
  it("create POSTs the body", async () => {
    const { http: h, calls } = http({ id: 9, name: "New" });
    await folders.create(h, { name: "New" });
    expect(calls[0]).toMatchObject({ method: "POST", path: "/decks/folders/", body: { name: "New" } });
  });
  it("update PATCHes /decks/folders/{id}/", async () => {
    const { http: h, calls } = http({ id: 9, name: "R" });
    await folders.update(h, "9", { name: "R" });
    expect(calls[0]).toMatchObject({ method: "PATCH", path: "/decks/folders/9/", body: { name: "R" } });
  });
  it("remove DELETEs and confirms", async () => {
    const { http: h, calls } = http(null);
    expect(await folders.remove(h, "9")).toEqual({ deleted: "9" });
    expect(calls[0]).toMatchObject({ method: "DELETE", path: "/decks/folders/9/" });
  });
});
