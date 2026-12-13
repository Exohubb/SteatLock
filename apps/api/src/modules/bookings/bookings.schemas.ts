/**
 * Request validation schemas for the bookings module.
 */
import { z } from "zod";

export const bookTicketsSchema = z
  .object({
    tickets: z.number().int("tickets must be a whole number").min(1, "tickets must be at least 1"),
  })
  .strict();

export type BookTicketsInput = z.infer<typeof bookTicketsSchema>;
