/**
 * Request validation schemas for the bookings module.
 */
import { z } from "zod";

// The upper bound keeps absurd quantities from reaching Postgres's 32-bit
// integer columns, where they would overflow and surface as a 500 instead
// of a clean validation error. No real event sells anywhere near this many
// tickets in one booking.
const MAX_REASONABLE_QUANTITY = 100_000;

export const bookTicketsSchema = z
  .object({
    tickets: z
      .number()
      .int("tickets must be a whole number")
      .min(1, "tickets must be at least 1")
      .max(MAX_REASONABLE_QUANTITY, `tickets must be at most ${MAX_REASONABLE_QUANTITY}`),
  })
  .strict();

export type BookTicketsInput = z.infer<typeof bookTicketsSchema>;
