/**
 * Event detail page with the booking panel. Booking state machine:
 * idle -> pending -> success | error. Success is only shown after the
 * server confirms the booking; a 409 for insufficient tickets refreshes
 * the displayed availability instead of leaving it stale.
 */
import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { Minus, Plus, MapPin, CalendarClock, ArrowLeft } from "lucide-react";
import { apiFetch, ApiError } from "../lib/api";
import type { Booking, SeatLockEvent } from "../types";
import { formatCategory, formatDateTime, formatMoney } from "../lib/format";
import { DigitalTicket } from "../components/DigitalTicket";

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [tickets, setTickets] = useState(1);
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);

  const eventQuery = useQuery({
    queryKey: ["event", id],
    queryFn: () => apiFetch<SeatLockEvent>(`/events/${id}`),
    enabled: Boolean(id),
  });

  const bookMutation = useMutation({
    mutationFn: () => apiFetch<Booking>(`/events/${id}/book`, { method: "POST", body: { tickets } }),
    onSuccess: (booking) => {
      setConfirmedBooking(booking);
      queryClient.invalidateQueries({ queryKey: ["event", id] });
      queryClient.invalidateQueries({ queryKey: ["events"] });
    },
    onError: () => {
      // Availability may have changed since the page loaded; refresh it
      // so the customer sees accurate numbers instead of a stale count.
      queryClient.invalidateQueries({ queryKey: ["event", id] });
    },
  });

  if (eventQuery.isLoading) {
    return <div className="mx-auto max-w-4xl animate-pulse px-4 py-16 sm:px-6">Loading event…</div>;
  }

  if (eventQuery.isError || !eventQuery.data) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6">
        <p className="text-[var(--color-muted)]">This event could not be found.</p>
        <Link to="/" className="focus-ring mt-4 inline-block font-medium text-[var(--color-accent)] underline">
          Back to events
        </Link>
      </div>
    );
  }

  const event = eventQuery.data;
  const canBook = !event.hasStarted && !event.isSoldOut;
  const maxTickets = Math.min(event.availableSeats, 10);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <Link to="/" className="focus-ring mb-6 inline-flex items-center gap-1 text-sm font-medium text-[var(--color-muted)] hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to events
      </Link>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <span className="rounded-full bg-[var(--color-accent)]/10 px-2.5 py-1 text-xs font-medium text-[var(--color-accent)]">
            {formatCategory(event.category)}
          </span>
          <h1 className="mt-3 font-display text-3xl sm:text-4xl">{event.name}</h1>

          <dl className="mt-4 flex flex-col gap-2 text-[var(--color-muted)]">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-5 w-5" aria-hidden="true" />
              {formatDateTime(event.startsAt)}
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="h-5 w-5" aria-hidden="true" />
              {event.venue}
            </div>
          </dl>

          {event.description && <p className="mt-6 leading-relaxed text-ink/90">{event.description}</p>}
        </div>

        <div className="lg:col-span-1">
          <div className="sticky top-20 rounded-lg border border-[var(--color-border)] bg-[var(--color-paper-raised)] p-5">
            {confirmedBooking ? (
              <DigitalTicket booking={confirmedBooking} event={event} />
            ) : (
              <>
                <div className="mb-4 flex items-baseline justify-between">
                  <span className="font-mono text-2xl font-semibold">{formatMoney(event.priceMinor)}</span>
                  <span className="text-sm text-[var(--color-muted)]">per ticket</span>
                </div>

                {event.hasStarted ? (
                  <StatusBanner tone="muted">This event has already started and can no longer be booked.</StatusBanner>
                ) : event.isSoldOut ? (
                  <StatusBanner tone="danger">This event is sold out.</StatusBanner>
                ) : (
                  <>
                    <label htmlFor="tickets" className="mb-1 block text-sm font-medium">
                      Tickets
                    </label>
                    <div className="mb-4 flex items-center gap-3">
                      <button
                        type="button"
                        aria-label="Decrease tickets"
                        onClick={() => setTickets((t) => Math.max(1, t - 1))}
                        disabled={tickets <= 1}
                        className="focus-ring flex h-9 w-9 items-center justify-center rounded-md border border-[var(--color-border)] disabled:opacity-40"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span id="tickets" className="w-8 text-center font-mono text-lg">
                        {tickets}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase tickets"
                        onClick={() => setTickets((t) => Math.min(maxTickets, t + 1))}
                        disabled={tickets >= maxTickets}
                        className="focus-ring flex h-9 w-9 items-center justify-center rounded-md border border-[var(--color-border)] disabled:opacity-40"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                      <span className="text-sm text-[var(--color-muted)]">{event.availableSeats} available</span>
                    </div>

                    <div className="mb-4 flex items-center justify-between border-t border-[var(--color-border)] pt-3 text-sm">
                      <span className="text-[var(--color-muted)]">Total</span>
                      <span className="font-mono text-lg font-semibold">{formatMoney(event.priceMinor * tickets)}</span>
                    </div>

                    {bookMutation.isError && (
                      <StatusBanner tone="danger">
                        {bookMutation.error instanceof ApiError
                          ? bookMutation.error.message
                          : "Something went wrong. Please try again."}
                      </StatusBanner>
                    )}

                    <button
                      type="button"
                      disabled={!canBook || bookMutation.isPending}
                      onClick={() => bookMutation.mutate()}
                      className="focus-ring w-full rounded-md bg-[var(--color-accent)] px-4 py-2.5 font-medium text-[var(--color-accent-ink)] disabled:opacity-60"
                    >
                      {bookMutation.isPending ? "Confirming booking…" : "Book tickets"}
                    </button>
                    <p className="mt-2 text-center text-xs text-[var(--color-muted)]">No payment is taken. This is a demo.</p>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatusBanner({ tone, children }: { tone: "danger" | "muted"; children: React.ReactNode }) {
  const toneClass =
    tone === "danger"
      ? "bg-[var(--color-danger-bg)] text-[var(--color-danger)]"
      : "bg-stone-200 text-stone-700";
  return <div role="status" className={`mb-4 rounded-md px-3 py-2 text-sm ${toneClass}`}>{children}</div>;
}
