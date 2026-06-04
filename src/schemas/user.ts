import { z } from "zod";

export const user = z
  .object({
    id: z.number().optional(),
    username: z.string().optional(),
    avatar: z.string().nullable().optional(),
  })
  .passthrough();

export type User = z.infer<typeof user>;
