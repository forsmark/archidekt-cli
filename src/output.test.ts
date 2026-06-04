import { describe, it, expect } from "vitest";
import { writeData, writeError } from "./output.js";
import { ArchidektError } from "./errors.js";

describe("writeData", () => {
  it("writes pretty JSON to the injected writer in json mode", () => {
    let out = "";
    writeData({ a: 1 }, { mode: "json", writer: (s) => (out += s) });
    expect(JSON.parse(out)).toEqual({ a: 1 });
  });

  it("renders a table when a known prettyTag is given", () => {
    let out = "";
    writeData(
      { results: [{ id: 7, displayName: "Island", edition: { editioncode: "M21" }, rarity: "common" }] },
      { mode: "pretty", writer: (s) => (out += s), prettyTag: "cards.search" },
    );
    expect(out).toContain("Island");
    expect(out).toContain("7");
  });
});

describe("writeError", () => {
  it("emits the error JSON shape in json mode", () => {
    let out = "";
    writeError(new ArchidektError("NOT_FOUND", "nope", { status: 404 }), {
      mode: "json",
      writer: (s) => (out += s),
    });
    expect(JSON.parse(out)).toEqual({
      error: { code: "NOT_FOUND", message: "nope", status: 404, details: null },
    });
  });

  it("wraps non-ArchidektError as HTTP", () => {
    let out = "";
    writeError(new Error("boom"), { mode: "json", writer: (s) => (out += s) });
    expect(JSON.parse(out).error.code).toBe("HTTP");
  });
});
