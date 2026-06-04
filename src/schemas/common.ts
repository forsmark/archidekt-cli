import { z } from "zod";

/** Standard Django REST Framework pagination envelope. */
export function paginated<T extends z.ZodTypeAny>(item: T) {
  return z
    .object({
      count: z.number().int(),
      next: z.string().nullable().optional(),
      previous: z.string().nullable().optional(),
      results: z.array(item),
    })
    .passthrough();
}

/** A loose user stub embedded in decks/cards/etc. */
export const userStub = z
  .object({
    id: z.number().optional(),
    username: z.string().optional(),
  })
  .passthrough();
