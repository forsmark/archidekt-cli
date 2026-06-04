import { describe, it, expect } from "vitest";
import { ArchidektError, exitCodeFor } from "./errors.js";

describe("ArchidektError", () => {
  it("serializes to the contract shape", () => {
    const e = new ArchidektError("NOT_FOUND", "missing", { status: 404, details: { x: 1 } });
    expect(e.toJSON()).toEqual({
      error: { code: "NOT_FOUND", message: "missing", status: 404, details: { x: 1 } },
    });
  });

  it("defaults status and details to null", () => {
    const e = new ArchidektError("NETWORK", "down");
    expect(e.toJSON().error).toMatchObject({ status: null, details: null });
  });
});

describe("exitCodeFor", () => {
  it.each([
    ["AUTH_MISSING", 2], ["AUTH_INVALID", 2], ["VALIDATION", 3],
    ["NOT_FOUND", 4], ["NETWORK", 5], ["SCHEMA", 6], ["HTTP", 1],
  ] as const)("%s -> %i", (code, exit) => {
    expect(exitCodeFor(code)).toBe(exit);
  });
});
