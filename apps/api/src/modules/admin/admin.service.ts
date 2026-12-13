/**
 * Aggregated, real database-backed metrics for the admin overview page.
 * Every number here is computed directly from the events and bookings
 * tables - nothing is estimated or hardcoded. Booking value is never
 * labelled "revenue": this project never takes a real payment.
 */
import type { PrismaClient } from "@prisma/client";

export async function getOverview(prisma: PrismaClient, now: Date = new Date()) {
  const upcomingWhere = { deletedAt: null, isLabFixture: false, startsAt: { gt: now } } as const;

  const [
    upcomingEventsCount,
    soldOutEventsCount,
    confirmedBookingsCount,
    ticketsBookedAggregate,
    inventoryAggregate,
    confirmedValueAggregate,
  ] = await Promise.all([
    prisma.event.count({ where: upcomingWhere }),
    prisma.event.count({ where: { ...upcomingWhere, availableSeats: 0 } }),
    prisma.booking.count({ where: { status: "CONFIRMED" } }),
    prisma.booking.aggregate({ where: { status: "CONFIRMED" }, _sum: { tickets: true } }),
    prisma.event.aggregate({ where: upcomingWhere, _sum: { availableSeats: true } }),
    prisma.booking.aggregate({ where: { status: "CONFIRMED" }, _sum: { totalPriceMinor: true } }),
  ]);

  return {
    upcomingEventsCount,
    soldOutEventsCount,
    confirmedBookingsCount,
    ticketsBookedCount: ticketsBookedAggregate._sum.tickets ?? 0,
    availableInventoryCount: inventoryAggregate._sum.availableSeats ?? 0,
    totalConfirmedBookingValueMinor: confirmedValueAggregate._sum.totalPriceMinor ?? 0,
  };
}
