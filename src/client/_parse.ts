import { z } from "zod";
import { ArchidektError } from "../errors.js";

export function parse<S extends z.ZodTypeAny>(schema: S, data: unknown): z.output<S> {
  const r = schema.safeParse(data);
  if (!r.success) {
    throw new ArchidektError("SCHEMA", "Response did not match expected schema", {
      details: r.error.issues,
    });
  }
  return r.data as z.output<S>;
}
