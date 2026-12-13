/**
 * The public landing page shown to logged-out visitors at "/". Shows
 * real upcoming events (from the public featured-events endpoint), not
 * just marketing copy, so a visitor understands the product before
 * creating an account.
 */
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { apiFetch, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { SeatLockEvent } from "../types";
import { EventCard } from "../components/EventCard";

export function LandingPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [demoError, setDemoError] = useState<string | null>(null);
  const [isStartingDemo, setIsStartingDemo] = useState(false);

  const featuredQuery = useQuery({
    queryKey: ["featured-events"],
    queryFn: () => apiFetch<{ data: SeatLockEvent[] }>("/public/featured-events"),
  });

  async function tryDemo() {
    setIsStartingDemo(true);
    setDemoError(null);
    try {
      await login("demo@seatlock.dev", "DemoPassword123!");
      navigate("/");
    } catch (err) {
      setDemoError(err instanceof ApiError ? err.message : "Could not start the demo. Please try logging in instead.");
    } finally {
      setIsStartingDemo(false);
    }
  }

  return (
    <div>
      <section className="border-b border-[var(--color-border)] bg-[var(--color-paper-raised)]">
        <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-24">
          <p className="text-sm font-medium uppercase tracking-wide text-[var(--color-accent)]">
            Event ticket booking, done honestly
          </p>
          <h1 className="mt-3 max-w-2xl font-display text-4xl leading-tight sm:text-5xl">
            Every ticket accounted for.
          </h1>
          <p className="mt-4 max-w-xl text-lg text-[var(--color-muted)]">
            Discover real events, book tickets that never oversell the venue, and manage your
            bookings in one place. No payment is ever taken — this is a demonstration project.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              to="/register"
              className="focus-ring inline-flex items-center gap-2 rounded-md bg-[var(--color-accent)] px-5 py-2.5 font-medium text-[var(--color-accent-ink)]"
            >
              Create a free account
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              to="/login"
              className="focus-ring rounded-md border border-[var(--color-border)] px-5 py-2.5 font-medium"
            >
              Log in
            </Link>
            <button
              type="button"
              onClick={tryDemo}
              disabled={isStartingDemo}
              className="focus-ring text-sm font-medium text-[var(--color-accent)] underline disabled:opacity-60"
            >
              {isStartingDemo ? "Starting demo…" : "Or try it instantly with a demo account →"}
            </button>
          </div>
          {demoError && (
            <p role="alert" className="mt-3 text-sm text-[var(--color-danger)]">
              {demoError}
            </p>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="mb-6 flex items-baseline justify-between">
          <h2 className="font-display text-2xl sm:text-3xl">Happening soon</h2>
          <Link to="/register" className="focus-ring text-sm font-medium text-[var(--color-accent)] underline">
            See all events
          </Link>
        </div>

        {featuredQuery.isLoading && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-48 animate-pulse rounded-lg bg-[var(--color-border)]/50" />
            ))}
          </div>
        )}

        {featuredQuery.isError && (
          <div className="rounded-lg border border-[var(--color-danger-bg)] bg-[var(--color-danger-bg)] p-6 text-center text-[var(--color-danger)]">
            Could not load events right now.{" "}
            <button type="button" onClick={() => featuredQuery.refetch()} className="focus-ring font-medium underline">
              Try again
            </button>
          </div>
        )}

        {featuredQuery.data && featuredQuery.data.data.length === 0 && (
          <div className="rounded-lg border border-dashed border-[var(--color-border)] p-12 text-center text-[var(--color-muted)]">
            No upcoming events right now — check back soon.
          </div>
        )}

        {featuredQuery.data && featuredQuery.data.data.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featuredQuery.data.data.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
