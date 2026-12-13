/**
 * Request validation schemas for the events module.
 */
import { z } from "zod";
import { EventCategory } from "@prisma/client";

export const createEventSchema = z
  .object({
    code: z.string().trim().min(1).max(40),
    name: z.string().trim().min(1).max(200),
    description: z.string().trim().max(2000).optional(),
    venue: z.string().trim().min(1).max(200),
    category: z.nativeEnum(EventCategory),
    startsAt: z.coerce.date(),
    priceMinor: z.number().int().min(0),
    totalCapacity: z.number().int().min(1),
  })
  .strict();

export type CreateEventInput = z.infer<typeof createEventSchema>;

// Seats are intentionally not part of the update schema: capacity may only
// change through POST /api/events/:id/add-seats, so a generic update can
// never create an inconsistent seat count.
export const updateEventSchema = z
  .object({
    code: z.string().trim().min(1).max(40).optional(),
    name: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().max(2000).optional(),
    venue: z.string().trim().min(1).max(200).optional(),
    category: z.nativeEnum(EventCategory).optional(),
    startsAt: z.coerce.date().optional(),
    priceMinor: z.number().int().min(0).optional(),
  })
  .strict();

export type UpdateEventInput = z.infer<typeof updateEventSchema>;

export const addSeatsSchema = z
  .object({
    seats: z.number().int().positive("seats must be a positive whole number"),
  })
  .strict();

export type AddSeatsInput = z.infer<typeof addSeatsSchema>;

export const eventSearchQuerySchema = z
  .object({
    name: z.string().trim().min(1).optional(),
    venue: z.string().trim().min(1).optional(),
    category: z.nativeEnum(EventCategory).optional(),
    dateFrom: z.coerce.date().optional(),
    dateTo: z.coerce.date().optional(),
    priceMin: z.coerce.number().int().min(0).optional(),
    priceMax: z.coerce.number().int().min(0).optional(),
    when: z.enum(["upcoming", "past", "all"]).optional(),
  })
  .strict();

export type EventSearchQuery = z.infer<typeof eventSearchQuerySchema>;
