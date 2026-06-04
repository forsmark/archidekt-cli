import { z } from "zod";
import { paginated } from "./common.js";

/** Loose by design — Archidekt cards carry dozens of fields and drift. */
export const card = z
  .object({
    id: z.number(),
    uid: z.string().optional(),
    displayName: z.string().nullable().optional(),
    collectorNumber: z.string().optional(),
    rarity: z.string().optional(),
    edition: z.object({}).passthrough().optional(),
    oracleCard: z.object({}).passthrough().optional(),
    prices: z.object({}).passthrough().optional(),
  })
  .passthrough();

export type Card = z.infer<typeof card>;

export const cardSearchResponse = paginated(card);
