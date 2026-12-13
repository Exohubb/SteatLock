/**
 * Integration tests for the public, unauthenticated featured-events
 * endpoint used by the landing page. This is the one deliberate exception
 * to "every event endpoint requires auth": a logged-out visitor should
 * see real upcoming events, not just marketing copy, without exposing
 * anything beyond what any ticketing site shows publicly.
 */
import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { createEvent } from "../helpers/factories.js";

const app = createApp();

describe("GET /api/public/featured-events", () => {
  it("returns upcoming events without requiring authentication", async () => {
    await createEvent({ name: "Public Festival" });

    const res = await request(app).get("/api/public/featured-events");

    expect(res.status).toBe(200);
    expect(res.body.data.some((e: { name: string }) => e.name === "Public Festival")).toBe(true);
  });

  it("excludes past events", async () => {
    await createEvent({ name: "Already Happened", startsAt: new Date(Date.now() - 86_400_000) });

    const res = await request(app).get("/api/public/featured-events");

    expect(res.status).toBe(200);
    expect(res.body.data.some((e: { name: string }) => e.name === "Already Happened")).toBe(false);
  });

  it("never returns more than 6 events", async () => {
    await Promise.all(Array.from({ length: 9 }).map((_, i) => createEvent({ name: `Bulk Event ${i}` })));

    const res = await request(app).get("/api/public/featured-events");

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeLessThanOrEqual(6);
  });

  it("does not require an Authorization header and never 401s", async () => {
    const res = await request(app).get("/api/public/featured-events");
    expect(res.status).not.toBe(401);
  });
});
