/**
 * Integration tests for updating, deleting and adding seats to events.
 */
import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { createEvent, createUser, tokenFor } from "../helpers/factories.js";
import { prisma } from "../../src/common/prisma.js";
import { Role } from "@prisma/client";

const app = createApp();

describe("PUT /api/events/:id", () => {
  it("[EVT-05] allows an admin to update event details", async () => {
    const admin = await createUser({ role: Role.ADMIN });
    const event = await createEvent({ name: "Old Name" });

    const res = await request(app)
      .put(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${tokenFor(admin)}`)
      .send({ name: "New Name" });

    expect(res.status).toBe(200);
    expect(res.body.name).toBe("New Name");
  });

  it("[EVT-05] rejects a non-admin with 403", async () => {
    const customer = await createUser({ role: Role.CUSTOMER });
    const event = await createEvent();

    const res = await request(app)
      .put(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${tokenFor(customer)}`)
      .send({ name: "Hacked" });

    expect(res.status).toBe(403);
  });

  it("[EVT-05] cannot be used to tamper with seat counts directly", async () => {
    const admin = await createUser({ role: Role.ADMIN });
    const event = await createEvent({ totalCapacity: 10, availableSeats: 10 });

    const res = await request(app)
      .put(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${tokenFor(admin)}`)
      .send({ availableSeats: 999 });

    expect(res.status).toBe(400);
  });

  it("[EVT-07] rejects renaming an event's code to one already in use", async () => {
    const admin = await createUser({ role: Role.ADMIN });
    await createEvent({ code: "TAKEN-CODE" });
    const event = await createEvent({ code: "FREE-CODE" });

    const res = await request(app)
      .put(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${tokenFor(admin)}`)
      .send({ code: "taken-code" });

    expect(res.status).toBe(409);
  });
});

describe("DELETE /api/events/:id", () => {
  it("[EVT-06] soft-deletes the event and hides it from listings", async () => {
    const admin = await createUser({ role: Role.ADMIN });
    const event = await createEvent({ name: "To Delete" });

    const res = await request(app)
      .delete(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${tokenFor(admin)}`);

    expect(res.status).toBe(204);

    const stillInDb = await prisma.event.findUnique({ where: { id: event.id } });
    expect(stillInDb).not.toBeNull();
    expect(stillInDb?.deletedAt).not.toBeNull();

    const listRes = await request(app)
      .get("/api/events")
      .set("Authorization", `Bearer ${tokenFor(admin)}`);
    expect(listRes.body.data.map((e: { id: string }) => e.id)).not.toContain(event.id);
  });

  it("[EVT-06] cancels confirmed bookings for the deleted event, preserving the booking rows", async () => {
    const admin = await createUser({ role: Role.ADMIN });
    const customer = await createUser({ role: Role.CUSTOMER });
    const event = await createEvent({ availableSeats: 5, totalCapacity: 5 });

    const booking = await prisma.booking.create({
      data: {
        reference: "TESTREF1",
        userId: customer.id,
        eventId: event.id,
        tickets: 2,
        unitPriceMinor: event.priceMinor,
        totalPriceMinor: event.priceMinor * 2,
        status: "CONFIRMED",
      },
    });

    await request(app)
      .delete(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${tokenFor(admin)}`);

    const updated = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(updated.status).toBe("CANCELLED");
    expect(updated.cancellationReason).toBe("EVENT_DELETED");
  });

  it("[EVT-06] rejects a non-admin with 403", async () => {
    const customer = await createUser({ role: Role.CUSTOMER });
    const event = await createEvent();

    const res = await request(app)
      .delete(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${tokenFor(customer)}`);

    expect(res.status).toBe(403);
  });
});

describe("POST /api/events/:id/add-seats", () => {
  it("[SEAT-01] increases both total capacity and available seats", async () => {
    const admin = await createUser({ role: Role.ADMIN });
    const event = await createEvent({ totalCapacity: 10, availableSeats: 4 });

    const res = await request(app)
      .post(`/api/events/${event.id}/add-seats`)
      .set("Authorization", `Bearer ${tokenFor(admin)}`)
      .send({ seats: 50 });

    expect(res.status).toBe(200);
    expect(res.body.totalCapacity).toBe(60);
    expect(res.body.availableSeats).toBe(54);
  });

  it("[SEAT-01] rejects zero, negative, and fractional seat counts", async () => {
    const admin = await createUser({ role: Role.ADMIN });
    const event = await createEvent();
    const token = tokenFor(admin);

    for (const seats of [0, -5, 2.5]) {
      const res = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .set("Authorization", `Bearer ${token}`)
        .send({ seats });
      expect(res.status).toBe(400);
    }
  });

  it("[SEAT-01] rejects a non-admin with 403", async () => {
    const customer = await createUser({ role: Role.CUSTOMER });
    const event = await createEvent();

    const res = await request(app)
      .post(`/api/events/${event.id}/add-seats`)
      .set("Authorization", `Bearer ${tokenFor(customer)}`)
      .send({ seats: 10 });

    expect(res.status).toBe(403);
  });
});
