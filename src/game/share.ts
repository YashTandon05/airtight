import { z } from "zod";

/** What a result link shows: only the scores, or also the rule from one try. */
export const shareChoice = z.union([z.literal("scores"), z.int().min(1).max(3)]);
export type ShareChoice = z.infer<typeof shareChoice>;
