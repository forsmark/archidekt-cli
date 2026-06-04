import { describe, it, expect } from "vitest";
import { maskToken } from "./mask.js";

describe("maskToken", () => {
  it("shows only the last 4 chars", () => {
    expect(maskToken("abcdefghij")).toBe("xxxxxxghij");
  });
  it("returns 'none' for empty", () => {
    expect(maskToken("")).toBe("none");
  });
});
