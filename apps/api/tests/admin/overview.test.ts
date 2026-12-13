/**
 * Integration tests for the admin overview endpoint: real, database-
 * backed metrics only, computed from fixtures with known values so each
 * number can be asserted exactly rather than just "is a number".
 */
import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { createEvent, createUser, tokenFor } from "../helpers/factories.js";
import { prisma } from "../../src/common/prisma.js";
import { Role } from "@prisma/client";

const app = createApp();

describe("GET /api/admin/overview", () => {
  it("requires authentication", async () => {
    const res = await request(app).get("/api/admin/overview");
    expect(res.status).toBe(401);
  });

  it("rejects a non-admin with 403", async () => {
    const customer = await createUser({ role: Role.CUSTOMER });
    const res = await request(app)
      .get("/api/admin/overview")
      .set("Authorization", `Bearer ${tokenFor(customer)}`);
    expect(res.status).toBe(403);
  });

  it("returns exact, database-backed metrics", async () => {
    const admin = await createUser({ role: Role.ADMIN });
    const customer = await createUser({ role: Role.CUSTOMER });

    // Two upcoming events: one sold out, one with seats left.
    const soldOut = await createEvent({ totalCapacity: 5, availableSeats: 0 });
    const available = await createEvent({ totalCapacity: 20, availableSeats: 15, priceMinor: 10000 });
    // A past event should not count toward "upcoming".
    await createEvent({ startsAt: new Date(Date.now() - 86_400_000) });

    // Two confirmed bookings and one cancelled booking (which must not count).
    await prisma.booking.create({
      data: {
        reference: "OVW-CONFIRMED-1",
        userId: customer.id,
        eventId: available.id,
        tickets: 3,
        unitPriceMinor: 10000,
        totalPriceMinor: 30000,
        status: "CONFIRMED",
      },
    });
    await prisma.booking.create({
      data: {
        reference: "OVW-CONFIRMED-2",
        userId: customer.id,
        eventId: soldOut.id,
        tickets: 5,
        unitPriceMinor: 20000,
        totalPriceMinor: 100000,
        status: "CONFIRMED",
      },
    });
    await prisma.booking.create({
      data: {
        reference: "OVW-CANCELLED-1",
        userId: customer.id,
        eventId: available.id,
        tickets: 2,
        unitPriceMinor: 10000,
        totalPriceMinor: 20000,
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancellationReason: "USER",
      },
    });

    const res = await request(app)
      .get("/api/admin/overview")
      .set("Authorization", `Bearer ${tokenFor(admin)}`);

    expect(res.status).toBe(200);
    expect(res.body.upcomingEventsCount).toBe(2);
    expect(res.body.soldOutEventsCount).toBe(1);
    expect(res.body.confirmedBookingsCount).toBe(2);
    expect(res.body.ticketsBookedCount).toBe(8); // 3 + 5, cancelled booking excluded
    expect(res.body.availableInventoryCount).toBe(15); // 0 + 15, past event excluded
    expect(res.body.totalConfirmedBookingValueMinor).toBe(130000); // 30000 + 100000

    // The response must never call this "revenue" - no real payment is taken.
    expect(JSON.stringify(res.body).toLowerCase()).not.toContain("revenue");
  });
});
