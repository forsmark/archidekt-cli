import { describe, it, expect } from "vitest";
import { paginated } from "./common.js";
import { z } from "zod";

describe("paginated", () => {
  it("accepts the DRF envelope with typed results", () => {
    const schema = paginated(z.object({ id: z.number() }));
    const parsed = schema.parse({ count: 2, next: null, previous: null, results: [{ id: 1 }, { id: 2 }] });
    expect(parsed.count).toBe(2);
    expect(parsed.results).toHaveLength(2);
  });

  it("tolerates a missing previous field", () => {
    const schema = paginated(z.object({ id: z.number() }));
    expect(() => schema.parse({ count: 1, next: null, results: [{ id: 1 }] })).not.toThrow();
  });
});
