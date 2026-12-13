import { Link } from "react-router-dom";
import { MapPin, CalendarClock } from "lucide-react";
import type { SeatLockEvent } from "../types";
import { formatCategory, formatDateTime, formatMoney } from "../lib/format";

const CATEGORY_ACCENT: Record<string, string> = {
  CONCERT: "bg-[var(--color-accent)]/10 text-[var(--color-accent)]",
  CONFERENCE: "bg-sky-100 text-sky-700",
  SPORTS: "bg-emerald-100 text-emerald-700",
  THEATRE: "bg-violet-100 text-violet-700",
  WORKSHOP: "bg-amber-100 text-amber-800",
  OTHER: "bg-stone-200 text-stone-700",
};

export function EventCard({ event }: { event: SeatLockEvent }) {
  const soldOut = event.isSoldOut;
  const low = !soldOut && event.availableSeats <= Math.max(5, event.totalCapacity * 0.1);

  return (
    <Link
      to={`/events/${event.id}`}
      className="focus-ring group flex flex-col gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-paper-raised)] p-5 transition-shadow hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-2">
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${CATEGORY_ACCENT[event.category] ?? CATEGORY_ACCENT.OTHER}`}>
          {formatCategory(event.category)}
        </span>
        {event.hasStarted ? (
          <span className="rounded-full bg-stone-200 px-2.5 py-1 text-xs font-medium text-stone-600">Started</span>
        ) : soldOut ? (
          <span className="rounded-full bg-[var(--color-danger-bg)] px-2.5 py-1 text-xs font-medium text-[var(--color-danger)]">
            Sold out
          </span>
        ) : low ? (
          <span className="rounded-full bg-[var(--color-warning-bg)] px-2.5 py-1 text-xs font-medium text-[var(--color-warning)]">
            {event.availableSeats} left
          </span>
        ) : null}
      </div>

      <h3 className="font-display text-xl leading-snug text-ink group-hover:text-[var(--color-accent)]">
        {event.name}
      </h3>

      <dl className="flex flex-col gap-1 text-sm text-[var(--color-muted)]">
        <div className="flex items-center gap-1.5">
          <CalendarClock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formatDateTime(event.startsAt)}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{event.venue}</span>
        </div>
      </dl>

      <div className="mt-auto pt-2 font-mono text-lg font-medium">{formatMoney(event.priceMinor)}</div>
    </Link>
  );
}
