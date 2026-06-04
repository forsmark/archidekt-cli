import { describe, it, expect } from "vitest";
import { z } from "zod";
import { parse } from "./_parse.js";
import { ArchidektError } from "../errors.js";

describe("parse", () => {
  it("returns typed data on a match", () => {
    expect(parse(z.object({ id: z.number() }), { id: 5 })).toEqual({ id: 5 });
  });

  it("throws SCHEMA on mismatch", () => {
    try {
      parse(z.object({ id: z.number() }), { id: "x" });
      throw new Error("should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(ArchidektError);
      expect((e as ArchidektError).code).toBe("SCHEMA");
    }
  });
});
