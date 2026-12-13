/**
 * Business logic for booking and cancelling tickets. The booking and
 * cancellation flows are the most concurrency-sensitive part of the
 * system, so both rely on a single atomic, conditional SQL statement
 * rather than a read-then-write sequence that could race.
 */
import { createHash } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import { AppError } from "../../common/errors.js";
import { generateBookingReference } from "./reference.js";
import type { BookTicketsInput } from "./bookings.schemas.js";

function serializeBooking(booking: {
  id: string;
  reference: string;
  userId: string;
  eventId: string;
  tickets: number;
  unitPriceMinor: number;
  totalPriceMinor: number;
  status: string;
  cancelledAt: Date | null;
  createdAt: Date;
}) {
  return {
    id: booking.id,
    reference: booking.reference,
    userId: booking.userId,
    eventId: booking.eventId,
    tickets: booking.tickets,
    unitPriceMinor: booking.unitPriceMinor,
    totalPriceMinor: booking.totalPriceMinor,
    status: booking.status,
    cancelledAt: booking.cancelledAt?.toISOString() ?? null,
    createdAt: booking.createdAt.toISOString(),
  };
}

/**
 * The atomic claim-and-create step shared by both the plain booking path
 * and the idempotent booking path. Takes a transaction client (`tx`) so
 * the caller controls what else happens in the same transaction (for the
 * idempotent path, that's also writing the idempotency-key row).
 *
 * The seat claim and the started-event check happen in one conditional
 * UPDATE: `WHERE deletedAt IS NULL AND startsAt > now AND availableSeats
 * >= tickets`. Postgres takes the row lock for this statement, so under
 * concurrent requests only as many of them can succeed as there are seats
 * - a read-then-write pattern could let two requests both read the same
 * available count and both succeed, overselling the event. If the
 * conditional update affects zero rows, the booking is rejected and
 * nothing in the database changes; the follow-up read only decides which
 * error message to return.
 */
async function claimAndCreateBooking(
  tx: Prisma.TransactionClient,
  eventId: string,
  userId: string,
  input: BookTicketsInput,
  now: Date,
) {
  const claim = await tx.event.updateMany({
    where: {
      id: eventId,
      deletedAt: null,
      startsAt: { gt: now },
      availableSeats: { gte: input.tickets },
    },
    data: { availableSeats: { decrement: input.tickets } },
  });

  if (claim.count === 0) {
    const event = await tx.event.findFirst({ where: { id: eventId, deletedAt: null } });
    if (!event) {
      throw AppError.notFound("Event not found.");
    }
    if (event.startsAt <= now) {
      throw AppError.conflict("EVENT_ALREADY_STARTED", "This event has already started and can no longer be booked.");
    }
    throw AppError.conflict(
      "INSUFFICIENT_TICKETS",
      `Only ${event.availableSeats} ticket(s) remain for this event.`,
    );
  }

  const event = await tx.event.findUniqueOrThrow({ where: { id: eventId } });

  return tx.booking.create({
    data: {
      reference: generateBookingReference(),
      userId,
      eventId,
      tickets: input.tickets,
      unitPriceMinor: event.priceMinor,
      totalPriceMinor: event.priceMinor * input.tickets,
      status: "CONFIRMED",
    },
  });
}

/** Books tickets for an event. See claimAndCreateBooking for the concurrency design. */
export async function bookTickets(
  prisma: PrismaClient,
  eventId: string,
  userId: string,
  input: BookTicketsInput,
) {
  const now = new Date();
  const booking = await prisma.$transaction((tx) => claimAndCreateBooking(tx, eventId, userId, input, now));
  return serializeBooking(booking);
}

function hashBookingRequest(eventId: string, input: BookTicketsInput): string {
  return createHash("sha256").update(JSON.stringify({ eventId, tickets: input.tickets })).digest("hex");
}

// A unique-constraint violation on the idempotency key means another
// concurrent request with the same key already won; the caller replays
// that request's booking instead of treating this as a hard failure.
class IdempotencyKeyRaceLost extends Error {}

/**
 * Books tickets, but idempotently when an Idempotency-Key header is
 * supplied: a repeated key with an identical payload replays the
 * original booking instead of creating a second one; a repeated key with
 * a different payload is rejected. The key is written in the same
 * transaction as the booking, so a rejected booking (insufficient
 * tickets, already started, etc.) never leaves a key behind - the same
 * key can be retried once the request becomes valid.
 */
export async function bookTicketsIdempotent(
  prisma: PrismaClient,
  eventId: string,
  userId: string,
  input: BookTicketsInput,
  idempotencyKey: string | undefined,
) {
  if (!idempotencyKey) {
    return { booking: await bookTickets(prisma, eventId, userId, input), replayed: false };
  }

  const requestHash = hashBookingRequest(eventId, input);

  const existing = await prisma.idempotencyKey.findUnique({
    where: { userId_key: { userId, key: idempotencyKey } },
  });
  if (existing) {
    return replayOrReject(prisma, existing.requestHash, existing.bookingId, requestHash);
  }

  const now = new Date();
  try {
    const booking = await prisma.$transaction(async (tx) => {
      const b = await claimAndCreateBooking(tx, eventId, userId, input, now);
      try {
        await tx.idempotencyKey.create({ data: { userId, key: idempotencyKey, requestHash, bookingId: b.id } });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          throw new IdempotencyKeyRaceLost();
        }
        throw error;
      }
      return b;
    });
    return { booking: serializeBooking(booking), replayed: false };
  } catch (error) {
    if (error instanceof IdempotencyKeyRaceLost) {
      // Someone else's request with the same key committed first (and our
      // own seat claim + booking just rolled back along with it). Replay
      // whichever booking actually won.
      const winner = await prisma.idempotencyKey.findUniqueOrThrow({
        where: { userId_key: { userId, key: idempotencyKey } },
      });
      return replayOrReject(prisma, winner.requestHash, winner.bookingId, requestHash);
    }
    throw error;
  }
}

async function replayOrReject(
  prisma: PrismaClient,
  storedHash: string,
  bookingId: string,
  requestHash: string,
) {
  if (storedHash !== requestHash) {
    throw new AppError(
      422,
      "IDEMPOTENCY_KEY_REUSED",
      "This idempotency key was already used with a different request.",
    );
  }
  const booking = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
  return { booking: serializeBooking(booking), replayed: true };
}

/**
 * Cancels a booking.
 *
 * The ownership check and the "cannot cancel twice" rule are both
 * enforced by a single conditional UPDATE: only a request whose
 * bookingId + userId + current status = CONFIRMED matches will flip the
 * row to CANCELLED. Under a concurrent double-cancel race, Postgres's row
 * lock means only one of the simultaneous requests can match that
 * condition, so seats are restored exactly once. If the match fails, a
 * follow-up read distinguishes "not found" from "not yours" from
 * "already cancelled" to return a precise error. The already-started
 * check happens after the flip and throws to roll back the whole
 * transaction (including the flip) if the event has started, since
 * cancellation is only allowed before an event begins.
 */
export async function cancelBooking(prisma: PrismaClient, bookingId: string, userId: string) {
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const claim = await tx.booking.updateMany({
      where: { id: bookingId, userId, status: "CONFIRMED" },
      data: { status: "CANCELLED", cancelledAt: now, cancellationReason: "USER" },
    });

    if (claim.count === 0) {
      const existing = await tx.booking.findUnique({ where: { id: bookingId } });
      if (!existing) {
        throw AppError.notFound("Booking not found.");
      }
      if (existing.userId !== userId) {
        throw AppError.forbidden("You can only cancel your own bookings.");
      }
      throw AppError.conflict("BOOKING_ALREADY_CANCELLED", "This booking has already been cancelled.");
    }

    const booking = await tx.booking.findUniqueOrThrow({ where: { id: bookingId } });
    const event = await tx.event.findUniqueOrThrow({ where: { id: booking.eventId } });

    if (event.startsAt <= now) {
      // Throwing here rolls back the whole transaction, including the
      // status flip above, so the booking stays CONFIRMED.
      throw AppError.conflict("EVENT_ALREADY_STARTED", "This event has already started; the booking can no longer be cancelled.");
    }

    await tx.event.update({
      where: { id: booking.eventId },
      data: { availableSeats: { increment: booking.tickets } },
    });

    return serializeBooking(booking);
  });
}

export async function listMyBookings(prisma: PrismaClient, userId: string) {
  const bookings = await prisma.booking.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: { event: true },
  });

  return bookings.map((booking) => ({
    ...serializeBooking(booking),
    event: {
      id: booking.event.id,
      name: booking.event.name,
      venue: booking.event.venue,
      category: booking.event.category,
      startsAt: booking.event.startsAt.toISOString(),
    },
  }));
}
