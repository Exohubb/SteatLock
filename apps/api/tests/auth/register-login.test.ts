/**
 * Integration tests for registration and login, run against a real
 * PostgreSQL test database through the actual HTTP layer.
 */
import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { prisma } from "../../src/common/prisma.js";

const app = createApp();

describe("POST /api/auth/register", () => {
  it("[AUTH-01] creates a customer account and returns a token", async () => {
    const res = await request(app).post("/api/auth/register").send({
      name: "Ada Lovelace",
      email: "ada@example.com",
      password: "Password123!",
    });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe("CUSTOMER");
    expect(res.body.user.email).toBe("ada@example.com");
    expect(res.body.user).not.toHaveProperty("passwordHash");
    expect(typeof res.body.token).toBe("string");

    const stored = await prisma.user.findUniqueOrThrow({ where: { email: "ada@example.com" } });
    expect(stored.passwordHash).not.toBe("Password123!");
  });

  it("[AUTH-06] ignores a role supplied in the request body and rejects it as an unknown field", async () => {
    const res = await request(app).post("/api/auth/register").send({
      name: "Mallory",
      email: "mallory@example.com",
      password: "Password123!",
      role: "ADMIN",
    });

    expect(res.status).toBe(400);
    const created = await prisma.user.findUnique({ where: { email: "mallory@example.com" } });
    expect(created).toBeNull();
  });

  it("[AUTH-08] rejects a password shorter than 8 characters", async () => {
    const res = await request(app).post("/api/auth/register").send({
      name: "Short Pw",
      email: "short@example.com",
      password: "abc123",
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("[EMAIL-UNIQUE] rejects a duplicate email with a clear 409", async () => {
    await request(app).post("/api/auth/register").send({
      name: "First",
      email: "dup@example.com",
      password: "Password123!",
    });

    const res = await request(app).post("/api/auth/register").send({
      name: "Second",
      email: "dup@example.com",
      password: "Password123!",
    });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("EMAIL_ALREADY_REGISTERED");
  });
});

describe("POST /api/auth/login", () => {
  it("[AUTH-02] logs in with correct credentials and returns a token", async () => {
    await request(app).post("/api/auth/register").send({
      name: "Login User",
      email: "login@example.com",
      password: "Password123!",
    });

    const res = await request(app).post("/api/auth/login").send({
      email: "login@example.com",
      password: "Password123!",
    });

    expect(res.status).toBe(200);
    expect(typeof res.body.token).toBe("string");
  });

  it("[AUTH-08] rejects an unknown email with a generic error", async () => {
    const res = await request(app).post("/api/auth/login").send({
      email: "nobody@example.com",
      password: "Password123!",
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_CREDENTIALS");
  });

  it("[AUTH-08] rejects the wrong password with the same generic error", async () => {
    await request(app).post("/api/auth/register").send({
      name: "Wrong Pw",
      email: "wrongpw@example.com",
      password: "Password123!",
    });

    const res = await request(app).post("/api/auth/login").send({
      email: "wrongpw@example.com",
      password: "SomethingElse1!",
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_CREDENTIALS");
  });
});
