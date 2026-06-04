import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";

function run(args: string[]): { stdout: string; status: number } {
  try {
    const stdout = execFileSync("npx", ["tsx", "src/bin.ts", ...args], { encoding: "utf8" });
    return { stdout, status: 0 };
  } catch (e: any) {
    return { stdout: (e.stdout ?? "") + (e.stderr ?? ""), status: e.status ?? 1 };
  }
}

describe("bin", () => {
  it("prints help listing every resource", () => {
    const { stdout } = run(["--help"]);
    for (const c of ["auth", "decks", "cards", "collection", "folders", "user"]) {
      expect(stdout).toContain(c);
    }
  });

  it("decks create --schema prints a body without network and exits 0", () => {
    const { stdout, status } = run(["decks", "create", "--schema"]);
    expect(status).toBe(0);
    expect(JSON.parse(stdout)).toMatchObject({ name: expect.any(String) });
  });
});
