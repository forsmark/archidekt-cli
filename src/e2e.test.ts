import { describe, it, expect } from "vitest";
import { createHttpClient } from "./client/http.js";
import { decks } from "./client/decks.js";
import { cards } from "./client/cards.js";

const LIVE = process.env.LIVE === "1";
const d = LIVE ? describe : describe.skip;

d("@live archidekt public API", () => {
  it("reads a public deck by id", async () => {
    const http = createHttpClient();
    const deck = await decks.get(http, "1");
    expect(deck.id).toBe(1);
  });

  it("searches decks", async () => {
    const http = createHttpClient();
    const r = await decks.search(http, { pageSize: 1 });
    expect(typeof r.count).toBe("number");
  });

  it("searches cards by name", async () => {
    const http = createHttpClient();
    const r = await cards.search(http, { name: "island", pageSize: 1 });
    expect(r.results.length).toBeGreaterThan(0);
  });
});
