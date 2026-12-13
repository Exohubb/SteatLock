/**
 * Business logic for booking and cancelling tickets. The booking and
 * cancellation flows are the most concurrency-sensitive part of the
 * system, so both rely on a single atomic, conditional SQL statement
 * rather than a read-then-write sequence that could race.
 */
import type { PrismaClient } from "@prisma/client";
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
 * Books tickets for an event.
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
export async function bookTickets(
  prisma: PrismaClient,
  eventId: string,
  userId: string,
  input: BookTicketsInput,
) {
  const now = new Date();

  return prisma.$transaction(async (tx) => {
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

    const booking = await tx.booking.create({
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
