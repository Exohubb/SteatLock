/**
 * Admin create/edit event form. Capacity can only be set at creation;
 * editing an existing event never touches seat counts (that happens only
 * through the dedicated add-seats action), so a generic update can never
 * produce an inconsistent inventory.
 */
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, ApiError } from "../../lib/api";
import type { SeatLockEvent } from "../../types";
import { FormField, inputClass } from "../../components/FormField";

const CATEGORIES = ["CONCERT", "CONFERENCE", "SPORTS", "THEATRE", "WORKSHOP", "OTHER"];

interface FormState {
  code: string;
  name: string;
  description: string;
  venue: string;
  category: string;
  startsAt: string;
  priceRupees: string;
  totalCapacity: string;
}

const EMPTY: FormState = {
  code: "",
  name: "",
  description: "",
  venue: "",
  category: "CONCERT",
  startsAt: "",
  priceRupees: "",
  totalCapacity: "",
};

function toLocalDateTimeInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AdminEventFormPage({ mode }: { mode: "create" | "edit" }) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [error, setError] = useState<string | null>(null);

  const eventQuery = useQuery({
    queryKey: ["event", id],
    queryFn: () => apiFetch<SeatLockEvent>(`/events/${id}`),
    enabled: mode === "edit" && Boolean(id),
  });

  // Populates the form from the fetched event exactly once per event
  // being edited, not every time eventQuery.data's object reference
  // changes. Without this guard, a second resolution of the same query
  // (observed in practice shortly after navigating here - e.g. a
  // background revalidation returning an equal-but-new object) re-runs
  // this effect and silently overwrites whatever the admin had already
  // typed back to the original server values, which is exactly the kind
  // of data-loss bug a "fill in the form, then it reverts moments later"
  // report describes.
  const populatedForEventId = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (id !== populatedForEventId.current) {
      populatedForEventId.current = undefined;
    }
    if (eventQuery.data && populatedForEventId.current !== id) {
      populatedForEventId.current = id;
      const e = eventQuery.data;
      setForm({
        code: e.code,
        name: e.name,
        description: e.description ?? "",
        venue: e.venue,
        category: e.category,
        startsAt: toLocalDateTimeInput(e.startsAt),
        priceRupees: String(e.priceMinor / 100),
        totalCapacity: String(e.totalCapacity),
      });
    }
  }, [eventQuery.data, id]);

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        code: form.code,
        name: form.name,
        description: form.description || undefined,
        venue: form.venue,
        category: form.category,
        startsAt: new Date(form.startsAt).toISOString(),
        priceMinor: Math.round(Number(form.priceRupees) * 100),
      };
      if (mode === "create") {
        return apiFetch<SeatLockEvent>("/events", {
          method: "POST",
          body: { ...payload, totalCapacity: Number(form.totalCapacity) },
        });
      }
      return apiFetch<SeatLockEvent>(`/events/${id}`, { method: "PUT", body: payload });
    },
    onSuccess: () => {
      // Removing (not just invalidating) the cached admin events list
      // guarantees the list page can't show stale pre-edit data for a
      // moment after navigating back to it: invalidateQueries only
      // triggers a refetch for an already-mounted observer, and at this
      // point AdminEventsPage isn't mounted yet, so a background refetch
      // would otherwise race against navigation and briefly render the
      // old cached result first.
      queryClient.removeQueries({ queryKey: ["admin-events"] });
      queryClient.removeQueries({ queryKey: ["event", id] });
      navigate("/admin/events");
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Could not save this event."),
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    saveMutation.mutate();
  }

  if (mode === "edit" && eventQuery.isLoading) {
    return <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">Loading event…</div>;
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-3xl">{mode === "create" ? "Create event" : "Edit event"}</h1>

      <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-5" noValidate>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <FormField label="Event code" htmlFor="code">
            <input
              id="code"
              required
              value={form.code}
              onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
              className={inputClass}
            />
          </FormField>
          <FormField label="Category" htmlFor="category">
            <select
              id="category"
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              className={inputClass}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c.charAt(0) + c.slice(1).toLowerCase()}
                </option>
              ))}
            </select>
          </FormField>
        </div>

        <FormField label="Name" htmlFor="name">
          <input
            id="name"
            required
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            className={inputClass}
          />
        </FormField>

        <FormField label="Description" htmlFor="description">
          <textarea
            id="description"
            rows={3}
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            className={inputClass}
          />
        </FormField>

        <FormField label="Venue" htmlFor="venue">
          <input
            id="venue"
            required
            value={form.venue}
            onChange={(e) => setForm((f) => ({ ...f, venue: e.target.value }))}
            className={inputClass}
          />
        </FormField>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <FormField label="Date and time" htmlFor="startsAt">
            <input
              id="startsAt"
              type="datetime-local"
              required
              value={form.startsAt}
              onChange={(e) => setForm((f) => ({ ...f, startsAt: e.target.value }))}
              className={inputClass}
            />
          </FormField>
          <FormField label="Price (₹)" htmlFor="price">
            <input
              id="price"
              type="number"
              min={0}
              step="0.01"
              required
              value={form.priceRupees}
              onChange={(e) => setForm((f) => ({ ...f, priceRupees: e.target.value }))}
              className={inputClass}
            />
          </FormField>
        </div>

        {mode === "create" ? (
          <FormField label="Total capacity" htmlFor="capacity">
            <input
              id="capacity"
              type="number"
              min={1}
              required
              value={form.totalCapacity}
              onChange={(e) => setForm((f) => ({ ...f, totalCapacity: e.target.value }))}
              className={inputClass}
            />
          </FormField>
        ) : (
          <p className="text-sm text-[var(--color-muted)]">
            Capacity can only be increased from the event list ("Add seats"), so editing never creates an
            inconsistent inventory.
          </p>
        )}

        {error && (
          <p role="alert" className="rounded-md bg-[var(--color-danger-bg)] px-3 py-2 text-sm text-[var(--color-danger)]">
            {error}
          </p>
        )}

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={saveMutation.isPending}
            className="focus-ring rounded-md bg-[var(--color-accent)] px-4 py-2.5 font-medium text-[var(--color-accent-ink)] disabled:opacity-60"
          >
            {saveMutation.isPending ? "Saving…" : mode === "create" ? "Create event" : "Save changes"}
          </button>
          <button type="button" onClick={() => navigate("/admin/events")} className="focus-ring rounded-md border border-[var(--color-border)] px-4 py-2.5 font-medium">
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
