/**
 * Integration tests for booking history and cancellation, including a
 * concurrency test proving a double-cancel race restores seats only once.
 */
import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { createEvent, createUser, tokenFor } from "../helpers/factories.js";
import { prisma } from "../../src/common/prisma.js";

const app = createApp();

async function bookAsUser(user: { id: string; role: string }, eventId: string, tickets = 1) {
  const res = await request(app)
    .post(`/api/events/${eventId}/book`)
    .set("Authorization", `Bearer ${tokenFor(user as never)}`)
    .send({ tickets });
  return res.body as { id: string };
}

describe("GET /api/bookings/me", () => {
  it("[HIST-01] returns only the authenticated user's bookings, with event info", async () => {
    const owner = await createUser();
    const other = await createUser();
    const event = await createEvent({ name: "History Event" });

    await bookAsUser(owner, event.id);
    await bookAsUser(other, event.id);

    const res = await request(app)
      .get("/api/bookings/me")
      .set("Authorization", `Bearer ${tokenFor(owner)}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].event.name).toBe("History Event");
  });

  it("requires authentication", async () => {
    const res = await request(app).get("/api/bookings/me");
    expect(res.status).toBe(401);
  });
});

describe("POST /api/bookings/:id/cancel", () => {
  it("[CAN-01] cancels the caller's own booking and restores inventory", async () => {
    const user = await createUser();
    const event = await createEvent({ availableSeats: 5, totalCapacity: 5 });
    const booking = await bookAsUser(user, event.id, 2);

    const res = await request(app)
      .post(`/api/bookings/${booking.id}/cancel`)
      .set("Authorization", `Bearer ${tokenFor(user)}`);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("CANCELLED");

    const updatedEvent = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(updatedEvent.availableSeats).toBe(5);
  });

  it("[CAN-01] rejects cancellation by a user who does not own the booking", async () => {
    const owner = await createUser();
    const stranger = await createUser();
    const event = await createEvent();
    const booking = await bookAsUser(owner, event.id);

    const res = await request(app)
      .post(`/api/bookings/${booking.id}/cancel`)
      .set("Authorization", `Bearer ${tokenFor(stranger)}`);

    expect(res.status).toBe(403);
  });

  it("[CAN-02] rejects cancellation once the event has started", async () => {
    const user = await createUser();
    const event = await createEvent({ startsAt: new Date(Date.now() + 5000) });
    const booking = await bookAsUser(user, event.id);

    await prisma.event.update({ where: { id: event.id }, data: { startsAt: new Date(Date.now() - 1000) } });

    const res = await request(app)
      .post(`/api/bookings/${booking.id}/cancel`)
      .set("Authorization", `Bearer ${tokenFor(user)}`);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("EVENT_ALREADY_STARTED");
  });

  it("[CAN-05] rejects cancelling the same booking twice", async () => {
    const user = await createUser();
    const event = await createEvent();
    const booking = await bookAsUser(user, event.id);

    const first = await request(app)
      .post(`/api/bookings/${booking.id}/cancel`)
      .set("Authorization", `Bearer ${tokenFor(user)}`);
    expect(first.status).toBe(200);

    const second = await request(app)
      .post(`/api/bookings/${booking.id}/cancel`)
      .set("Authorization", `Bearer ${tokenFor(user)}`);

    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe("BOOKING_ALREADY_CANCELLED");
  });

  it("returns 404 for a non-existent booking", async () => {
    const user = await createUser();
    const res = await request(app)
      .post("/api/bookings/00000000-0000-0000-0000-000000000000/cancel")
      .set("Authorization", `Bearer ${tokenFor(user)}`);
    expect(res.status).toBe(404);
  });

  it("[CAN-06] restores seats exactly once under a concurrent double-cancel race", async () => {
    const user = await createUser();
    const event = await createEvent({ availableSeats: 10, totalCapacity: 10 });
    const booking = await bookAsUser(user, event.id, 4);

    const afterBooking = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(afterBooking.availableSeats).toBe(6);

    const token = tokenFor(user);
    const results = await Promise.all(
      Array.from({ length: 10 }).map(() =>
        request(app).post(`/api/bookings/${booking.id}/cancel`).set("Authorization", `Bearer ${token}`),
      ),
    );

    const succeeded = results.filter((r) => r.status === 200);
    expect(succeeded).toHaveLength(1);

    const finalEvent = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(finalEvent.availableSeats).toBe(10);
  });
});
