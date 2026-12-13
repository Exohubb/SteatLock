/**
 * Integration tests for booking tickets, including a real concurrency
 * test that fires simultaneous HTTP requests at a limited-inventory event
 * and verifies the final database state, not just HTTP status codes.
 */
import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { createEvent, createUser, tokenFor } from "../helpers/factories.js";
import { prisma } from "../../src/common/prisma.js";

const app = createApp();

describe("POST /api/events/:id/book", () => {
  it("[BKG-01] books tickets, decrements inventory, and snapshots the price", async () => {
    const user = await createUser();
    const event = await createEvent({ priceMinor: 25000, totalCapacity: 10, availableSeats: 10 });

    const res = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${tokenFor(user)}`)
      .send({ tickets: 3 });

    expect(res.status).toBe(201);
    expect(res.body.tickets).toBe(3);
    expect(res.body.unitPriceMinor).toBe(25000);
    expect(res.body.totalPriceMinor).toBe(75000);
    expect(res.body.status).toBe("CONFIRMED");
    expect(typeof res.body.reference).toBe("string");

    const updatedEvent = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(updatedEvent.availableSeats).toBe(7);
  });

  it("[BKG-07] keeps a booking's price unchanged after the event price later changes", async () => {
    const user = await createUser();
    const event = await createEvent({ priceMinor: 10000 });

    const bookRes = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${tokenFor(user)}`)
      .send({ tickets: 1 });

    await prisma.event.update({ where: { id: event.id }, data: { priceMinor: 99999 } });

    const booking = await prisma.booking.findUniqueOrThrow({ where: { id: bookRes.body.id } });
    expect(booking.unitPriceMinor).toBe(10000);
  });

  it.each([0, -1, 1.5, "two"])("[BKG-02] rejects an invalid ticket count (%s) without changing inventory", async (tickets) => {
    const user = await createUser();
    const event = await createEvent({ availableSeats: 10 });

    const res = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${tokenFor(user)}`)
      .send({ tickets });

    expect(res.status).toBe(400);
    const unchanged = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(unchanged.availableSeats).toBe(10);
  });

  it("[BKG-03] rejects a request for more tickets than available, without changing inventory", async () => {
    const user = await createUser();
    const event = await createEvent({ availableSeats: 2 });

    const res = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${tokenFor(user)}`)
      .send({ tickets: 3 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("INSUFFICIENT_TICKETS");
    const unchanged = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(unchanged.availableSeats).toBe(2);
  });

  it("[BKG-04] rejects booking an event that has already started", async () => {
    const user = await createUser();
    const event = await createEvent({ startsAt: new Date(Date.now() - 60_000), availableSeats: 10 });

    const res = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${tokenFor(user)}`)
      .send({ tickets: 1 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("EVENT_ALREADY_STARTED");
    const unchanged = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(unchanged.availableSeats).toBe(10);
  });

  it("returns 404 for a non-existent event", async () => {
    const user = await createUser();
    const res = await request(app)
      .post("/api/events/00000000-0000-0000-0000-000000000000/book")
      .set("Authorization", `Bearer ${tokenFor(user)}`)
      .send({ tickets: 1 });

    expect(res.status).toBe(404);
  });

  it("requires authentication", async () => {
    const event = await createEvent();
    const res = await request(app).post(`/api/events/${event.id}/book`).send({ tickets: 1 });
    expect(res.status).toBe(401);
  });

  it(
    "[REL-01] never oversells under concurrent load: 30 simultaneous requests for 1 ticket " +
      "against an event with 10 seats result in exactly 10 confirmed bookings",
    async () => {
      const event = await createEvent({ totalCapacity: 10, availableSeats: 10 });
      const users = await Promise.all(Array.from({ length: 30 }).map(() => createUser()));

      const results = await Promise.all(
        users.map((user) =>
          request(app)
            .post(`/api/events/${event.id}/book`)
            .set("Authorization", `Bearer ${tokenFor(user)}`)
            .send({ tickets: 1 }),
        ),
      );

      const succeeded = results.filter((r) => r.status === 201);
      const rejected = results.filter((r) => r.status === 409);
      const unexpected = results.filter((r) => r.status !== 201 && r.status !== 409);

      expect(unexpected).toHaveLength(0);
      expect(succeeded).toHaveLength(10);
      expect(rejected).toHaveLength(20);
      rejected.forEach((r) => expect(r.body.error.code).toBe("INSUFFICIENT_TICKETS"));

      const finalEvent = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
      expect(finalEvent.availableSeats).toBe(0);

      const confirmedCount = await prisma.booking.count({
        where: { eventId: event.id, status: "CONFIRMED" },
      });
      expect(confirmedCount).toBe(10);
    },
  );
});
