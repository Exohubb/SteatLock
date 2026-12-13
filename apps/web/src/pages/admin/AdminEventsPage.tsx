/**
 * Admin event management: list, search, create, edit, delete, add seats.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, Pencil, PackagePlus } from "lucide-react";
import { apiFetch, ApiError } from "../../lib/api";
import type { SeatLockEvent } from "../../types";
import { formatCategory, formatDateTime, formatMoney } from "../../lib/format";
import { AdminTabs } from "../../components/AdminTabs";

export function AdminEventsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [addSeatsForId, setAddSeatsForId] = useState<string | null>(null);
  const [seatsValue, setSeatsValue] = useState("50");
  const [actionError, setActionError] = useState<string | null>(null);

  const eventsQuery = useQuery({
    queryKey: ["admin-events"],
    queryFn: () => apiFetch<{ data: SeatLockEvent[] }>("/events/search?when=all"),
    // Always fetch fresh data when this page mounts, rather than relying
    // on exact cache-invalidation timing from whichever other page
    // navigated here (the create/edit form, in particular). This is the
    // robust fix for an admin occasionally seeing pre-edit data: it
    // doesn't depend on a removeQueries/navigate ordering guarantee at
    // all, so there's nothing left to race.
    refetchOnMount: "always",
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/events/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-events"] });
      setPendingDeleteId(null);
    },
    onError: (err) => setActionError(err instanceof ApiError ? err.message : "Could not delete this event."),
  });

  const addSeatsMutation = useMutation({
    mutationFn: ({ id, seats }: { id: string; seats: number }) =>
      apiFetch<SeatLockEvent>(`/events/${id}/add-seats`, { method: "POST", body: { seats } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-events"] });
      setAddSeatsForId(null);
    },
    onError: (err) => setActionError(err instanceof ApiError ? err.message : "Could not add seats."),
  });

  const events = (eventsQuery.data?.data ?? []).filter((e) =>
    e.name.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <AdminTabs />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl">Event management</h1>
          <p className="mt-1 text-[var(--color-muted)]">Create, update and manage inventory for every event.</p>
        </div>
        <Link
          to="/admin/events/new"
          className="focus-ring inline-flex items-center gap-2 rounded-md bg-[var(--color-accent)] px-4 py-2.5 font-medium text-[var(--color-accent-ink)]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New event
        </Link>
      </div>

      <input
        type="search"
        placeholder="Filter by name…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        aria-label="Filter events by name"
        className="focus-ring mb-4 w-full max-w-sm rounded-md border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
      />

      {actionError && (
        <p role="alert" className="mb-4 rounded-md bg-[var(--color-danger-bg)] px-3 py-2 text-sm text-[var(--color-danger)]">
          {actionError}
        </p>
      )}

      {eventsQuery.isLoading && <p className="text-[var(--color-muted)]">Loading events…</p>}

      {events.length === 0 && !eventsQuery.isLoading && (
        <div className="rounded-lg border border-dashed border-[var(--color-border)] p-12 text-center text-[var(--color-muted)]">
          No events match.
        </div>
      )}

      <div className="flex flex-col gap-3">
        {events.map((event) => {
          const utilisation = Math.round(((event.totalCapacity - event.availableSeats) / event.totalCapacity) * 100);
          return (
            <div
              key={event.id}
              data-testid="admin-event-row"
              className="flex flex-col gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-paper-raised)] p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-[var(--color-muted)]">{event.code}</span>
                  <span className="rounded-full bg-[var(--color-accent)]/10 px-2 py-0.5 text-xs font-medium text-[var(--color-accent)]">
                    {formatCategory(event.category)}
                  </span>
                  {event.hasStarted && (
                    <span className="rounded-full bg-stone-200 px-2 py-0.5 text-xs font-medium text-stone-600">Started</span>
                  )}
                </div>
                <h3 className="truncate font-display text-lg">{event.name}</h3>
                <p className="text-sm text-[var(--color-muted)]">
                  {formatDateTime(event.startsAt)} · {event.venue} · {formatMoney(event.priceMinor)}
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <div className="h-1.5 w-40 overflow-hidden rounded-full bg-[var(--color-border)]">
                    <div className="h-full bg-[var(--color-accent)]" style={{ width: `${utilisation}%` }} />
                  </div>
                  <span className="text-xs text-[var(--color-muted)]">
                    {event.availableSeats} / {event.totalCapacity} available
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {addSeatsForId === event.id ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      value={seatsValue}
                      onChange={(e) => setSeatsValue(e.target.value)}
                      aria-label="Seats to add"
                      className="focus-ring w-20 rounded-md border border-[var(--color-border)] px-2 py-1.5 text-sm"
                    />
                    <button
                      type="button"
                      disabled={addSeatsMutation.isPending}
                      onClick={() => addSeatsMutation.mutate({ id: event.id, seats: Number(seatsValue) })}
                      className="focus-ring rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
                    >
                      Add
                    </button>
                    <button type="button" onClick={() => setAddSeatsForId(null)} className="focus-ring text-sm">
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setAddSeatsForId(event.id);
                      setActionError(null);
                    }}
                    className="focus-ring inline-flex items-center gap-1 rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm font-medium"
                  >
                    <PackagePlus className="h-4 w-4" aria-hidden="true" />
                    Add seats
                  </button>
                )}

                <Link
                  to={`/admin/events/${event.id}/edit`}
                  className="focus-ring inline-flex items-center gap-1 rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm font-medium"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  Edit
                </Link>

                {pendingDeleteId === event.id ? (
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-[var(--color-muted)]">Delete?</span>
                    <button
                      type="button"
                      disabled={deleteMutation.isPending}
                      onClick={() => deleteMutation.mutate(event.id)}
                      className="focus-ring rounded-md bg-[var(--color-danger)] px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
                    >
                      Confirm
                    </button>
                    <button type="button" onClick={() => setPendingDeleteId(null)} className="focus-ring text-sm">
                      No
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setPendingDeleteId(event.id);
                      setActionError(null);
                    }}
                    className="focus-ring inline-flex items-center gap-1 rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm font-medium text-[var(--color-danger)]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Delete
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
