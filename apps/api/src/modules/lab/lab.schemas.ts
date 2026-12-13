/**
 * Validation for the Reliability Lab's run request. Bounds are hard caps,
 * not suggestions: they exist specifically so this endpoint can never be
 * used as unrestricted load-generation tooling.
 */
import { z } from "zod";

export const runScenarioSchema = z
  .object({
    seats: z.number().int().min(1).max(500),
    attempts: z.number().int().min(1).max(300),
    ticketsPerAttempt: z.number().int().min(1).max(5).default(1),
  })
  .strict();

export type RunScenarioInput = z.infer<typeof runScenarioSchema>;
