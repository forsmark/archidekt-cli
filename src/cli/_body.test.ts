import { describe, it, expect } from "vitest";
import { writeFileSync, rmSync } from "node:fs";
import { readBody, emitSchema, requireFile } from "./_body.js";
import { ArchidektError } from "../errors.js";

describe("readBody", () => {
  it("parses a JSON file", async () => {
    const p = "/tmp/archidekt-body-test.json";
    writeFileSync(p, JSON.stringify({ a: 1 }));
    expect(await readBody(p)).toEqual({ a: 1 });
    rmSync(p);
  });

  it("throws VALIDATION on bad JSON", async () => {
    const p = "/tmp/archidekt-bad.json";
    writeFileSync(p, "{not json");
    await expect(readBody(p)).rejects.toMatchObject({ code: "VALIDATION" });
    rmSync(p);
  });
});

describe("emitSchema", () => {
  it("writes the example to stdout dep", () => {
    let out = "";
    emitSchema({ ex: true }, { stdout: (s) => (out += s) });
    expect(JSON.parse(out)).toEqual({ ex: true });
  });
});

describe("requireFile", () => {
  it("returns true when file is present", () => {
    expect(requireFile({ file: "x.json" }, {})).toBe(true);
  });
  it("returns false and writes an error when absent", () => {
    let err = "";
    process.exitCode = 0;
    expect(requireFile({}, { stderr: (s) => (err += s) })).toBe(false);
    expect(JSON.parse(err).error.code).toBe("VALIDATION");
    process.exitCode = 0;
  });
});

void ArchidektError;
