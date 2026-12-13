/**
 * Integration tests for idempotent booking retries. A client that sends
 * the same Idempotency-Key header twice (e.g. after a network timeout)
 * must get the original booking replayed, not a second one created.
 */
import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { createEvent, createUser, tokenFor } from "../helpers/factories.js";
import { prisma } from "../../src/common/prisma.js";

const app = createApp();

describe("POST /api/events/:id/book with Idempotency-Key", () => {
  it("replays the original booking for a repeated key with the same payload", async () => {
    const user = await createUser();
    const event = await createEvent({ availableSeats: 10 });
    const token = tokenFor(user);
    const key = "retry-key-1";

    const first = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", key)
      .send({ tickets: 2 });

    expect(first.status).toBe(201);

    const second = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", key)
      .send({ tickets: 2 });

    expect(second.status).toBe(200);
    expect(second.headers["idempotent-replayed"]).toBe("true");
    expect(second.body.id).toBe(first.body.id);

    // Inventory must only reflect ONE booking, not two.
    const updatedEvent = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(updatedEvent.availableSeats).toBe(8);
    const bookingCount = await prisma.booking.count({ where: { eventId: event.id } });
    expect(bookingCount).toBe(1);
  });

  it("rejects a repeated key with a different payload (422)", async () => {
    const user = await createUser();
    const event = await createEvent({ availableSeats: 10 });
    const token = tokenFor(user);
    const key = "retry-key-2";

    await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", key)
      .send({ tickets: 2 });

    const conflicting = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", key)
      .send({ tickets: 5 });

    expect(conflicting.status).toBe(422);
    expect(conflicting.body.error.code).toBe("IDEMPOTENCY_KEY_REUSED");

    // The conflicting request must not have changed inventory.
    const updatedEvent = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(updatedEvent.availableSeats).toBe(8);
  });

  it("does not persist a key for a rejected booking, so the same key can be retried", async () => {
    const user = await createUser();
    const event = await createEvent({ availableSeats: 1 });
    const token = tokenFor(user);
    const key = "retry-key-3";

    const rejected = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", key)
      .send({ tickets: 5 }); // exceeds availability

    expect(rejected.status).toBe(409);

    const retried = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", key)
      .send({ tickets: 1 }); // now a valid request, same key

    expect(retried.status).toBe(201);
  });

  it("[REL-03] under concurrent retries with the same key, creates exactly one booking", async () => {
    const user = await createUser();
    const event = await createEvent({ availableSeats: 10 });
    const token = tokenFor(user);
    const key = "retry-key-concurrent";

    const results = await Promise.all(
      Array.from({ length: 10 }).map(() =>
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set("Authorization", `Bearer ${token}`)
          .set("Idempotency-Key", key)
          .send({ tickets: 1 }),
      ),
    );

    results.forEach((r) => expect([200, 201]).toContain(r.status));
    const bookingIds = new Set(results.map((r) => r.body.id));
    expect(bookingIds.size).toBe(1);

    const updatedEvent = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(updatedEvent.availableSeats).toBe(9);
    const bookingCount = await prisma.booking.count({ where: { eventId: event.id } });
    expect(bookingCount).toBe(1);
  });

  it("without an Idempotency-Key header, behaves exactly as before (each request is independent)", async () => {
    const user = await createUser();
    const event = await createEvent({ availableSeats: 10 });
    const token = tokenFor(user);

    const first = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${token}`)
      .send({ tickets: 1 });
    const second = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${token}`)
      .send({ tickets: 1 });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(first.body.id).not.toBe(second.body.id);
  });
});
