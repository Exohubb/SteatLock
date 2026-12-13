/**
 * A single shared Prisma Client instance for the whole process. Creating a
 * new client per request would exhaust the database connection pool.
 */
import { PrismaClient } from "@prisma/client";

export const prisma = new PrismaClient();
