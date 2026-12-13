/**
 * Event discovery page: combinable search/filters, stored in URL params
 * so a filtered view can be shared or bookmarked.
 */
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Search, X } from "lucide-react";
import { apiFetch } from "../lib/api";
import type { SeatLockEvent } from "../types";
import { EventCard } from "../components/EventCard";

const CATEGORIES = ["CONCERT", "CONFERENCE", "SPORTS", "THEATRE", "WORKSHOP", "OTHER"];

export function EventsPage() {
  const [params, setParams] = useSearchParams();
  const [nameInput, setNameInput] = useState(params.get("name") ?? "");

  const name = params.get("name") ?? "";
  const category = params.get("category") ?? "";
  const venue = params.get("venue") ?? "";
  const priceMax = params.get("priceMax") ?? "";
  const dateFrom = params.get("dateFrom") ?? "";
  const dateTo = params.get("dateTo") ?? "";

  function updateParam(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  // Debounce the free-text name search so every keystroke doesn't fire a
  // request. This must be useEffect, not useMemo: useMemo's return value
  // becomes the memoized value, not a cleanup function, so a timer set up
  // that way is never actually cleared. That bug previously left orphaned
  // setTimeout callbacks running after this component unmounted, each of
  // which still called updateParam -> setSearchParams(..., { replace:
  // true }) against the router's shared history object from a stale
  // closure - silently forcing navigation back to "/" moments after the
  // user had already navigated elsewhere, including mid-click on an
  // unrelated page. useEffect's cleanup runs on every dependency change
  // and on unmount, so at most one timer is ever pending.
  useEffect(() => {
    const handle = setTimeout(() => updateParam("name", nameInput), 300);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nameInput]);

  const hasFilters = Boolean(name || category || venue || priceMax || dateFrom || dateTo);

  const query = useQuery({
    queryKey: ["events", { name, category, venue, priceMax, dateFrom, dateTo }],
    queryFn: () => {
      const search = new URLSearchParams();
      if (name) search.set("name", name);
      if (category) search.set("category", category);
      if (venue) search.set("venue", venue);
      if (priceMax) search.set("priceMax", String(Number(priceMax) * 100));
      if (dateFrom) search.set("dateFrom", new Date(dateFrom).toISOString());
      if (dateTo) search.set("dateTo", new Date(dateTo).toISOString());
      const path = hasFilters ? `/events/search?${search.toString()}` : "/events";
      return apiFetch<{ data: SeatLockEvent[] }>(path);
    },
  });

  function clearFilters() {
    setParams({}, { replace: true });
    setNameInput("");
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <h1 className="font-display text-3xl sm:text-4xl">Discover upcoming events</h1>
        <p className="mt-1 text-[var(--color-muted)]">Every ticket accounted for.</p>
      </div>

      <div className="mb-8 flex flex-col gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-paper-raised)] p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted)]" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search events by name"
            placeholder="Search by event name…"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            className="focus-ring w-full rounded-md border border-[var(--color-border)] bg-white py-2.5 pl-9 pr-3"
          />
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <select
            aria-label="Category"
            value={category}
            onChange={(e) => updateParam("category", e.target.value)}
            className="focus-ring rounded-md border border-[var(--color-border)] bg-white px-2 py-2 text-sm"
          >
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c.charAt(0) + c.slice(1).toLowerCase()}
              </option>
            ))}
          </select>
          <input
            aria-label="Venue"
            placeholder="Venue"
            value={venue}
            onChange={(e) => updateParam("venue", e.target.value)}
            className="focus-ring rounded-md border border-[var(--color-border)] bg-white px-2 py-2 text-sm"
          />
          <input
            aria-label="Maximum price in rupees"
            type="number"
            min={0}
            placeholder="Max price (₹)"
            value={priceMax}
            onChange={(e) => updateParam("priceMax", e.target.value)}
            className="focus-ring rounded-md border border-[var(--color-border)] bg-white px-2 py-2 text-sm"
          />
          <input
            aria-label="From date"
            type="date"
            value={dateFrom}
            onChange={(e) => updateParam("dateFrom", e.target.value)}
            className="focus-ring rounded-md border border-[var(--color-border)] bg-white px-2 py-2 text-sm"
          />
          <input
            aria-label="To date"
            type="date"
            value={dateTo}
            onChange={(e) => updateParam("dateTo", e.target.value)}
            className="focus-ring rounded-md border border-[var(--color-border)] bg-white px-2 py-2 text-sm"
          />
        </div>

        {hasFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="focus-ring inline-flex w-fit items-center gap-1 text-sm font-medium text-[var(--color-accent)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Clear filters
          </button>
        )}
      </div>

      {query.isLoading && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-48 animate-pulse rounded-lg bg-[var(--color-border)]/50" />
          ))}
        </div>
      )}

      {query.isError && (
        <div className="rounded-lg border border-[var(--color-danger-bg)] bg-[var(--color-danger-bg)] p-6 text-center text-[var(--color-danger)]">
          Could not load events.{" "}
          <button type="button" onClick={() => query.refetch()} className="focus-ring font-medium underline">
            Try again
          </button>
        </div>
      )}

      {query.data && query.data.data.length === 0 && (
        <div className="rounded-lg border border-dashed border-[var(--color-border)] p-12 text-center text-[var(--color-muted)]">
          No events match your filters.
        </div>
      )}

      {query.data && query.data.data.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {query.data.data.map((event) => (
            <EventCard key={event.id} event={event} />
          ))}
        </div>
      )}
    </div>
  );
}
