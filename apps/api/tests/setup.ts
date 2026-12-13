/**
 * Global test setup: points the app at the isolated test database and
 * truncates every table before each test so integration tests never leak
 * state into one another.
 */
import "dotenv/config";
import { beforeEach, afterAll } from "vitest";

if (!process.env.TEST_DATABASE_URL) {
  throw new Error("TEST_DATABASE_URL must be set to run the test suite.");
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.JWT_SECRET ??= "test-only-secret-at-least-16-chars";

const { prisma } = await import("../src/common/prisma.js");

beforeEach(async () => {
  await prisma.$transaction([
    prisma.booking.deleteMany(),
    prisma.event.deleteMany(),
    prisma.user.deleteMany(),
  ]);
});

afterAll(async () => {
  await prisma.$disconnect();
});
