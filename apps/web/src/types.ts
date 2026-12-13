/**
 * Shared frontend types mirroring the API's response shapes.
 */
export type Role = "CUSTOMER" | "ADMIN";

export type EventCategory =
  | "CONCERT"
  | "CONFERENCE"
  | "SPORTS"
  | "THEATRE"
  | "WORKSHOP"
  | "OTHER";

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface SeatLockEvent {
  id: string;
  code: string;
  name: string;
  description: string | null;
  venue: string;
  category: EventCategory;
  startsAt: string;
  priceMinor: number;
  totalCapacity: number;
  availableSeats: number;
  hasStarted: boolean;
  isSoldOut: boolean;
  createdAt: string;
  updatedAt: string;
}

export type BookingStatus = "CONFIRMED" | "CANCELLED";

export interface Booking {
  id: string;
  reference: string;
  userId: string;
  eventId: string;
  tickets: number;
  unitPriceMinor: number;
  totalPriceMinor: number;
  status: BookingStatus;
  cancelledAt: string | null;
  createdAt: string;
  event?: {
    id: string;
    name: string;
    venue: string;
    category: EventCategory;
    startsAt: string;
  };
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}
