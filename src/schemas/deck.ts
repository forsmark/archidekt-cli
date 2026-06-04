import { z } from "zod";
import { paginated, userStub } from "./common.js";

export const deck = z
  .object({
    id: z.number(),
    name: z.string().optional(),
    deckFormat: z.number().nullable().optional(),
    description: z.string().nullable().optional(),
    private: z.boolean().optional(),
    owner: userStub.optional(),
    categories: z.array(z.object({}).passthrough()).optional(),
    cards: z.array(z.object({}).passthrough()).optional(),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
  })
  .passthrough();

export type Deck = z.infer<typeof deck>;

/** Search returns lighter deck rows; keep it loose. */
export const deckSearchResponse = paginated(z.object({ id: z.number() }).passthrough());

export const deckBody = z
  .object({
    name: z.string(),
    deckFormat: z.number().optional(),
    description: z.string().optional(),
    private: z.boolean().optional(),
  })
  .passthrough();

export type DeckBody = z.infer<typeof deckBody>;

export const deckBodyExample: DeckBody = {
  name: "My New Deck",
  deckFormat: 3,
  description: "",
  private: false,
};
