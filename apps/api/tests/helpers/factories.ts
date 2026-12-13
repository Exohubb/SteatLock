/**
 * Small helpers for creating test fixtures directly in the database,
 * bypassing the HTTP layer so tests can set up state precisely and quickly.
 */
import bcrypt from "bcrypt";
import { Role, EventCategory, type PrismaClient } from "@prisma/client";
import jwt from "jsonwebtoken";
import { prisma } from "../../src/common/prisma.js";

export async function createUser(
  overrides: Partial<{ email: string; name: string; password: string; role: Role }> = {},
) {
  const passwordHash = await bcrypt.hash(overrides.password ?? "Password123!", 4);
  return prisma.user.create({
    data: {
      email: overrides.email ?? `user-${Date.now()}-${Math.random()}@example.com`,
      name: overrides.name ?? "Test User",
      passwordHash,
      role: overrides.role ?? Role.CUSTOMER,
    },
  });
}

export function tokenFor(user: { id: string; role: Role }) {
  return jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_SECRET as string, {
    expiresIn: "2h",
  });
}

export async function createEvent(
  overrides: Partial<{
    code: string;
    name: string;
    venue: string;
    category: EventCategory;
    startsAt: Date;
    priceMinor: number;
    totalCapacity: number;
    availableSeats: number;
  }> = {},
) {
  const totalCapacity = overrides.totalCapacity ?? 100;
  return prisma.event.create({
    data: {
      code: overrides.code ?? `EVT-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
      name: overrides.name ?? "Test Event",
      venue: overrides.venue ?? "Test Venue",
      category: overrides.category ?? EventCategory.CONCERT,
      startsAt: overrides.startsAt ?? new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
      priceMinor: overrides.priceMinor ?? 50000,
      totalCapacity,
      availableSeats: overrides.availableSeats ?? totalCapacity,
    },
  });
}

export type { PrismaClient };
