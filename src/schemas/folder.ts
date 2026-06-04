import { z } from "zod";
import { paginated } from "./common.js";

export const folder = z
  .object({
    id: z.number(),
    name: z.string().optional(),
    parentFolder: z.number().nullable().optional(),
  })
  .passthrough();

export type Folder = z.infer<typeof folder>;

/** Set true in Task 17 Step 0 if the list endpoint returns a bare array. */
export const LIST_IS_ARRAY = false;

export const folderListResponse = LIST_IS_ARRAY ? z.array(folder) : paginated(folder);

export const folderBody = z
  .object({ name: z.string(), parentFolder: z.number().nullable().optional() })
  .passthrough();

export type FolderBody = z.infer<typeof folderBody>;

export const folderBodyExample: FolderBody = { name: "My Folder", parentFolder: null };
