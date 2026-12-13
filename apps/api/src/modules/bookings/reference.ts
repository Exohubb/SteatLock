/**
 * Generates a short, human-readable booking reference shown on the
 * customer's digital ticket. It does not need to be cryptographically
 * unique on its own - the database column has a unique constraint, which
 * is the actual source of truth for uniqueness.
 */
import { randomBytes } from "node:crypto";

export function generateBookingReference(): string {
  const suffix = randomBytes(4).toString("hex").toUpperCase();
  return `SL-${suffix}`;
}
