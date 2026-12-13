-- CreateEnum
CREATE TYPE "Role" AS ENUM ('CUSTOMER', 'ADMIN');

-- CreateEnum
CREATE TYPE "EventCategory" AS ENUM ('CONCERT', 'CONFERENCE', 'SPORTS', 'THEATRE', 'WORKSHOP', 'OTHER');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('CONFIRMED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CancellationReason" AS ENUM ('USER', 'EVENT_DELETED');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'CUSTOMER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "events" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "venue" TEXT NOT NULL,
    "category" "EventCategory" NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "priceMinor" INTEGER NOT NULL,
    "totalCapacity" INTEGER NOT NULL,
    "availableSeats" INTEGER NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bookings" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "tickets" INTEGER NOT NULL,
    "unitPriceMinor" INTEGER NOT NULL,
    "totalPriceMinor" INTEGER NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'CONFIRMED',
    "cancelledAt" TIMESTAMP(3),
    "cancellationReason" "CancellationReason",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "events_code_key" ON "events"("code");

-- CreateIndex
CREATE INDEX "events_startsAt_idx" ON "events"("startsAt");

-- CreateIndex
CREATE INDEX "events_category_idx" ON "events"("category");

-- CreateIndex
CREATE INDEX "events_venue_idx" ON "events"("venue");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_reference_key" ON "bookings"("reference");

-- CreateIndex
CREATE INDEX "bookings_userId_createdAt_idx" ON "bookings"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "bookings_eventId_status_idx" ON "bookings"("eventId", "status");

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Business-critical CHECK constraints.
-- These are a second line of defence behind the application logic: even if
-- a future code change introduced a bug, the database itself refuses to
-- store an impossible state.

-- Available seats can never be negative, and can never exceed the total
-- capacity allocated for the event. This is the last line of defence
-- against overbooking under concurrent requests.
ALTER TABLE "events" ADD CONSTRAINT "events_available_seats_range"
  CHECK ("availableSeats" >= 0 AND "availableSeats" <= "totalCapacity");

ALTER TABLE "events" ADD CONSTRAINT "events_total_capacity_non_negative"
  CHECK ("totalCapacity" >= 0);

ALTER TABLE "events" ADD CONSTRAINT "events_price_non_negative"
  CHECK ("priceMinor" >= 0);

-- A booking must always request at least one ticket.
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_tickets_positive"
  CHECK ("tickets" >= 1);

-- The stored total must always equal unit price multiplied by ticket count,
-- so a booking's price breakdown can never be internally inconsistent.
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_total_matches_unit_price"
  CHECK ("totalPriceMinor" = "unitPriceMinor" * "tickets");

-- A cancelled booking must always record when and why it was cancelled,
-- and a confirmed booking must not carry cancellation metadata.
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_cancellation_metadata_consistent"
  CHECK (
    ("status" = 'CANCELLED' AND "cancelledAt" IS NOT NULL AND "cancellationReason" IS NOT NULL)
    OR
    ("status" = 'CONFIRMED' AND "cancelledAt" IS NULL AND "cancellationReason" IS NULL)
  );

-- Case-insensitive uniqueness for event codes and user emails, so
-- "SUMMER-FEST" and "summer-fest" cannot both exist.
CREATE UNIQUE INDEX "events_code_ci_unique" ON "events" (LOWER("code"));
CREATE UNIQUE INDEX "users_email_ci_unique" ON "users" (LOWER("email"));

