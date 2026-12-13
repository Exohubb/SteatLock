/**
 * A digital ticket. The notched tear-line is the one place in the
 * interface that visually resembles a physical ticket, deliberately kept
 * out of the rest of the UI.
 */
import { CheckCircle2, XCircle } from "lucide-react";
import type { Booking, SeatLockEvent } from "../types";
import { formatDateTime, formatMoney } from "../lib/format";

export function DigitalTicket({
  booking,
  event,
}: {
  booking: Booking;
  event: Pick<SeatLockEvent, "name" | "venue" | "startsAt">;
}) {
  const cancelled = booking.status === "CANCELLED";

  return (
    <div className="relative overflow-hidden rounded-lg border border-[var(--color-border)] bg-white">
      <div className="flex items-start justify-between gap-2 p-5">
        <div>
          <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">Booking reference</p>
          <p className="font-mono text-lg font-semibold">{booking.reference}</p>
        </div>
        {cancelled ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-stone-200 px-2.5 py-1 text-xs font-medium text-stone-600">
            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Cancelled
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-success-bg)] px-2.5 py-1 text-xs font-medium text-[var(--color-success)]">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Confirmed
          </span>
        )}
      </div>

      <div className="relative border-t border-dashed border-[var(--color-border)] px-5 py-4">
        <span className="absolute -left-2.5 top-1/2 h-5 w-5 -translate-y-1/2 rounded-full bg-[var(--color-paper)]" />
        <span className="absolute -right-2.5 top-1/2 h-5 w-5 -translate-y-1/2 rounded-full bg-[var(--color-paper)]" />

        <h3 className="font-display text-lg">{event.name}</h3>
        <p className="mt-1 text-sm text-[var(--color-muted)]">{formatDateTime(event.startsAt)}</p>
        <p className="text-sm text-[var(--color-muted)]">{event.venue}</p>

        <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
          <div>
            <dt className="text-[var(--color-muted)]">Tickets</dt>
            <dd className="font-mono font-medium">{booking.tickets}</dd>
          </div>
          <div>
            <dt className="text-[var(--color-muted)]">Total paid</dt>
            <dd className="font-mono font-medium">{formatMoney(booking.totalPriceMinor)}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
