/**
 * Admin overview: real, database-backed metrics only. No charts that
 * don't convey information, no invented numbers. Booking value is
 * deliberately not labelled "revenue" - no real payment is ever taken.
 */
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarCheck, Ticket, PackageCheck, PackageX, Wallet, AlertTriangle } from "lucide-react";
import { apiFetch } from "../../lib/api";
import { formatMoney } from "../../lib/format";
import { AdminTabs } from "../../components/AdminTabs";

interface Overview {
  upcomingEventsCount: number;
  soldOutEventsCount: number;
  confirmedBookingsCount: number;
  ticketsBookedCount: number;
  availableInventoryCount: number;
  totalConfirmedBookingValueMinor: number;
}

function MetricCard({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: typeof Ticket;
  label: string;
  value: string;
  tone?: "warning";
}) {
  return (
    <div className="min-w-0 rounded-lg border border-[var(--color-border)] bg-[var(--color-paper-raised)] p-5">
      <div className="flex items-start gap-2 text-sm leading-snug text-[var(--color-muted)]">
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${tone === "warning" ? "text-[var(--color-warning)]" : ""}`} aria-hidden="true" />
        <span>{label}</span>
      </div>
      <p className="mt-2 break-words font-mono text-2xl font-semibold">{value}</p>
    </div>
  );
}

export function AdminOverviewPage() {
  const overviewQuery = useQuery({
    queryKey: ["admin-overview"],
    queryFn: () => apiFetch<Overview>("/admin/overview"),
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <AdminTabs />
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl">Operations overview</h1>
          <p className="mt-1 text-[var(--color-muted)]">Real, database-backed metrics. No payments are processed in this project.</p>
        </div>
        <Link
          to="/admin/events"
          className="focus-ring inline-flex items-center gap-2 rounded-md bg-[var(--color-accent)] px-4 py-2.5 font-medium text-[var(--color-accent-ink)]"
        >
          Manage events
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      {overviewQuery.isLoading && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 2xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-lg bg-[var(--color-border)]/50" />
          ))}
        </div>
      )}

      {overviewQuery.isError && (
        <div className="rounded-lg border border-[var(--color-danger-bg)] bg-[var(--color-danger-bg)] p-6 text-center text-[var(--color-danger)]">
          Could not load the overview.{" "}
          <button type="button" onClick={() => overviewQuery.refetch()} className="focus-ring font-medium underline">
            Try again
          </button>
        </div>
      )}

      {overviewQuery.data && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 2xl:grid-cols-6">
          <MetricCard icon={CalendarCheck} label="Upcoming events" value={String(overviewQuery.data.upcomingEventsCount)} />
          <MetricCard
            icon={AlertTriangle}
            label="Sold-out events"
            value={String(overviewQuery.data.soldOutEventsCount)}
            tone={overviewQuery.data.soldOutEventsCount > 0 ? "warning" : undefined}
          />
          <MetricCard icon={Ticket} label="Confirmed bookings" value={String(overviewQuery.data.confirmedBookingsCount)} />
          <MetricCard icon={PackageCheck} label="Tickets booked" value={String(overviewQuery.data.ticketsBookedCount)} />
          <MetricCard icon={PackageX} label="Seats remaining" value={String(overviewQuery.data.availableInventoryCount)} />
          <MetricCard icon={Wallet} label="Confirmed booking value" value={formatMoney(overviewQuery.data.totalConfirmedBookingValueMinor)} />
        </div>
      )}

      <p className="mt-6 text-xs text-[var(--color-muted)]">
        "Confirmed booking value" is the sum of confirmed bookings' recorded price. No real
        payment is taken anywhere in this project, so this figure is never described as revenue.
      </p>
    </div>
  );
}
