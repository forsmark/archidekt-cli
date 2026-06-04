import { describe, it, expect } from "vitest";
import { collection } from "./collection.js";

function http(payload: unknown) {
  const calls: any[] = [];
  return { http: { request: async (req: any) => (calls.push(req), payload) } as any, calls };
}

describe("collection", () => {
  it("list hits /collection/ with pageSize", async () => {
    const { http: h, calls } = http({ count: 0, next: null, results: [] });
    await collection.list(h, { pageSize: 50 });
    expect(calls[0]).toMatchObject({ method: "GET", path: "/collection/", query: { pageSize: 50 } });
  });
  it("add POSTs the body to /collection/", async () => {
    const { http: h, calls } = http({ ok: true });
    await collection.add(h, [{ card: 1, quantity: 2 }]);
    expect(calls[0]).toMatchObject({ method: "POST", path: "/collection/", body: [{ card: 1, quantity: 2 }] });
  });
  it("update PATCHes /collection/", async () => {
    const { http: h, calls } = http({ ok: true });
    await collection.update(h, [{ card: 1, quantity: 5 }]);
    expect(calls[0]).toMatchObject({ method: "PATCH", path: "/collection/", body: [{ card: 1, quantity: 5 }] });
  });
  it("remove POSTs to /collection/delete/", async () => {
    const { http: h, calls } = http(null);
    await collection.remove(h, [{ card: 1 }]);
    expect(calls[0]).toMatchObject({ method: "POST", path: "/collection/delete/", body: [{ card: 1 }] });
  });
});
