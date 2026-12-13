/**
 * Business logic for events: creation, search, update, soft deletion and
 * seat management. Kept free of Express types so it is easy to unit- and
 * integration-test directly.
 */
import { Prisma, type PrismaClient } from "@prisma/client";
import { AppError } from "../../common/errors.js";
import type {
  AddSeatsInput,
  CreateEventInput,
  EventSearchQuery,
  UpdateEventInput,
} from "./events.schemas.js";

function serializeEvent(event: {
  id: string;
  code: string;
  name: string;
  description: string | null;
  venue: string;
  category: string;
  startsAt: Date;
  priceMinor: number;
  totalCapacity: number;
  availableSeats: number;
  createdAt: Date;
  updatedAt: Date;
}, now: Date = new Date()) {
  return {
    id: event.id,
    code: event.code,
    name: event.name,
    description: event.description,
    venue: event.venue,
    category: event.category,
    startsAt: event.startsAt.toISOString(),
    priceMinor: event.priceMinor,
    totalCapacity: event.totalCapacity,
    availableSeats: event.availableSeats,
    hasStarted: event.startsAt.getTime() <= now.getTime(),
    isSoldOut: event.availableSeats === 0,
    createdAt: event.createdAt.toISOString(),
    updatedAt: event.updatedAt.toISOString(),
  };
}

export async function createEvent(prisma: PrismaClient, input: CreateEventInput) {
  try {
    const event = await prisma.event.create({
      data: {
        code: input.code.toUpperCase(),
        name: input.name,
        description: input.description,
        venue: input.venue,
        category: input.category,
        startsAt: input.startsAt,
        priceMinor: input.priceMinor,
        totalCapacity: input.totalCapacity,
        availableSeats: input.totalCapacity,
      },
    });
    return serializeEvent(event);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw AppError.conflict("EVENT_CODE_ALREADY_EXISTS", "An event with this code already exists.");
    }
    throw error;
  }
}

function buildWhere(query: EventSearchQuery, now: Date): Prisma.EventWhereInput {
  // Reliability Lab fixtures are never visible through any customer- or
  // admin-facing listing, regardless of other filters.
  const where: Prisma.EventWhereInput = { deletedAt: null, isLabFixture: false };

  if (query.when !== "all") {
    where.startsAt = query.when === "past" ? { lt: now } : { gt: now };
  }

  if (query.name) {
    where.name = { contains: query.name, mode: "insensitive" };
  }
  if (query.venue) {
    where.venue = { contains: query.venue, mode: "insensitive" };
  }
  if (query.category) {
    where.category = query.category;
  }
  if (query.dateFrom || query.dateTo) {
    where.startsAt = {
      ...(typeof where.startsAt === "object" ? where.startsAt : {}),
      ...(query.dateFrom ? { gte: query.dateFrom } : {}),
      ...(query.dateTo ? { lte: query.dateTo } : {}),
    };
  }
  if (query.priceMin !== undefined || query.priceMax !== undefined) {
    where.priceMinor = {
      ...(query.priceMin !== undefined ? { gte: query.priceMin } : {}),
      ...(query.priceMax !== undefined ? { lte: query.priceMax } : {}),
    };
  }

  return where;
}

export async function listEvents(prisma: PrismaClient, query: EventSearchQuery, now: Date = new Date()) {
  const where = buildWhere(query, now);
  const events = await prisma.event.findMany({ where, orderBy: { startsAt: "asc" } });
  return events.map((e) => serializeEvent(e, now));
}

export async function getEventById(prisma: PrismaClient, id: string, now: Date = new Date()) {
  const event = await prisma.event.findFirst({ where: { id, deletedAt: null, isLabFixture: false } });
  if (!event) {
    throw AppError.notFound("Event not found.");
  }
  return serializeEvent(event, now);
}

export async function updateEvent(prisma: PrismaClient, id: string, input: UpdateEventInput) {
  const existing = await prisma.event.findFirst({ where: { id, deletedAt: null } });
  if (!existing) {
    throw AppError.notFound("Event not found.");
  }

  try {
    const event = await prisma.event.update({
      where: { id },
      data: {
        ...input,
        code: input.code ? input.code.toUpperCase() : undefined,
      },
    });
    return serializeEvent(event);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw AppError.conflict("EVENT_CODE_ALREADY_EXISTS", "An event with this code already exists.");
    }
    throw error;
  }
}

/**
 * Soft-deletes an event and cancels its confirmed bookings in one
 * transaction. The event row and every booking row are preserved; the
 * event simply disappears from discovery because every query filters out
 * rows with deletedAt set.
 */
export async function deleteEvent(prisma: PrismaClient, id: string, now: Date = new Date()) {
  const existing = await prisma.event.findFirst({ where: { id, deletedAt: null } });
  if (!existing) {
    throw AppError.notFound("Event not found.");
  }

  await prisma.$transaction([
    prisma.event.update({ where: { id }, data: { deletedAt: now } }),
    prisma.booking.updateMany({
      where: { eventId: id, status: "CONFIRMED" },
      data: { status: "CANCELLED", cancelledAt: now, cancellationReason: "EVENT_DELETED" },
    }),
  ]);
}

export async function addSeats(prisma: PrismaClient, id: string, input: AddSeatsInput) {
  const existing = await prisma.event.findFirst({ where: { id, deletedAt: null } });
  if (!existing) {
    throw AppError.notFound("Event not found.");
  }

  const event = await prisma.event.update({
    where: { id },
    data: {
      totalCapacity: { increment: input.seats },
      availableSeats: { increment: input.seats },
    },
  });
  return serializeEvent(event);
}
