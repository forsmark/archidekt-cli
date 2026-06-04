import { z } from "zod";
import { paginated } from "./common.js";

export const collectionCard = z
  .object({
    id: z.number().optional(),
    quantity: z.number().optional(),
    card: z.object({}).passthrough().optional(),
  })
  .passthrough();

export const collectionListResponse = paginated(collectionCard);

/** Mutation body: an array of card refs. Loose — shape confirmed in Task 18 Step 0. */
export const collectionBody = z.array(z.object({}).passthrough());

export const collectionAddExample = [{ card: 123456, quantity: 1 }];
export const collectionRemoveExample = [{ card: 123456 }];
