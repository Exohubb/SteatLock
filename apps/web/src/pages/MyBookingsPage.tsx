/**
 * My Bookings page: upcoming and past bookings as ticket stubs, with a
 * confirmation step before cancelling.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, ApiError } from "../lib/api";
import type { Booking } from "../types";
import { DigitalTicket } from "../components/DigitalTicket";

export function MyBookingsPage() {
  const queryClient = useQueryClient();
  const [pendingCancelId, setPendingCancelId] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const bookingsQuery = useQuery({
    queryKey: ["myBookings"],
    queryFn: () => apiFetch<{ data: Booking[] }>("/bookings/me"),
  });

  const cancelMutation = useMutation({
    mutationFn: (bookingId: string) => apiFetch<Booking>(`/bookings/${bookingId}/cancel`, { method: "POST" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["myBookings"] });
      setPendingCancelId(null);
      setCancelError(null);
    },
    onError: (err) => {
      setCancelError(err instanceof ApiError ? err.message : "Could not cancel this booking.");
    },
  });

  if (bookingsQuery.isLoading) {
    return <div className="mx-auto max-w-3xl animate-pulse px-4 py-16 sm:px-6">Loading your bookings…</div>;
  }

  if (bookingsQuery.isError) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
        <p className="text-[var(--color-danger)]">Could not load your bookings.</p>
        <button
          type="button"
          onClick={() => bookingsQuery.refetch()}
          className="focus-ring mt-3 font-medium text-[var(--color-accent)] underline"
        >
          Try again
        </button>
      </div>
    );
  }

  const bookings = bookingsQuery.data?.data ?? [];

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-3xl">My Bookings</h1>
      <p className="mt-1 text-[var(--color-muted)]">Your confirmed and cancelled tickets.</p>

      {bookings.length === 0 ? (
        <div className="mt-8 rounded-lg border border-dashed border-[var(--color-border)] p-12 text-center text-[var(--color-muted)]">
          You haven't booked any events yet.
        </div>
      ) : (
        <ul className="mt-8 flex flex-col gap-4">
          {bookings.map((booking) => {
            const eligible =
              booking.status === "CONFIRMED" && booking.event && new Date(booking.event.startsAt) > new Date();

            return (
              <li key={booking.id}>
                <DigitalTicket booking={booking} event={booking.event!} />
                {eligible && (
                  <div className="mt-2 flex items-center justify-end gap-3">
                    {pendingCancelId === booking.id ? (
                      <>
                        <span className="text-sm text-[var(--color-muted)]">Cancel this booking?</span>
                        <button
                          type="button"
                          onClick={() => setPendingCancelId(null)}
                          className="focus-ring text-sm font-medium"
                        >
                          Keep it
                        </button>
                        <button
                          type="button"
                          disabled={cancelMutation.isPending}
                          onClick={() => cancelMutation.mutate(booking.id)}
                          className="focus-ring rounded-md bg-[var(--color-danger)] px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
                        >
                          {cancelMutation.isPending ? "Cancelling…" : "Yes, cancel"}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setPendingCancelId(booking.id);
                          setCancelError(null);
                        }}
                        className="focus-ring text-sm font-medium text-[var(--color-danger)] underline"
                      >
                        Cancel booking
                      </button>
                    )}
                  </div>
                )}
                {cancelError && pendingCancelId === null && (
                  <p role="alert" className="mt-1 text-right text-sm text-[var(--color-danger)]">
                    {cancelError}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
