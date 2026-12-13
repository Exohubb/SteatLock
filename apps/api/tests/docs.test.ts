/**
 * Sanity tests for the API documentation endpoints: the spec must load,
 * be valid enough to contain every mandatory path, and the Swagger UI
 * page must actually render.
 */
import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";

const app = createApp();

const MANDATORY_PATHS = [
  "/auth/register",
  "/auth/login",
  "/events",
  "/events/search",
  "/events/{id}",
  "/events/{id}/book",
  "/events/{id}/add-seats",
  "/bookings/me",
  "/bookings/{id}/cancel",
];

describe("API documentation", () => {
  it("serves the raw OpenAPI document as JSON", async () => {
    const res = await request(app).get("/api/openapi.json");
    expect(res.status).toBe(200);
    expect(res.body.openapi).toMatch(/^3\./);
    for (const path of MANDATORY_PATHS) {
      expect(res.body.paths).toHaveProperty(path);
    }
  });

  it("serves the Swagger UI page", async () => {
    const res = await request(app).get("/api/docs/");
    expect(res.status).toBe(200);
    expect(res.text).toContain("swagger-ui");
  });
});
