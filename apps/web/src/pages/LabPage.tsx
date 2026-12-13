/**
 * The Reliability Lab: lets a reviewer trigger a real concurrent-load run
 * against a disposable fixture and see the actual measured results, and
 * lists the business-rule scenarios this project verifies with tests,
 * linking to the real test file on GitHub for each one.
 */
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { FlaskConical, CheckCircle2, XCircle, ExternalLink, AlertTriangle, ChevronDown } from "lucide-react";
import { apiFetch, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";

const REPO_URL = "https://github.com/Exohubb/SteatLock/blob/main";

interface AttemptLogEntry {
  index: number;
  httpStatus: number;
  outcome: "succeeded" | "rejected" | "unexpected_error";
  errorCode: string | null;
  latencyMs: number;
}

interface RunReport {
  attemptsRequested: number;
  seatsAvailable: number;
  ticketsPerAttempt: number;
  succeeded: number;
  expectedRejections: number;
  unexpectedErrors: number;
  ticketsAllocated: number;
  remainingInventory: number;
  overbookedTickets: number;
  dbConsistencyVerified: boolean;
  durationMs: number;
  responseTimeMs: { min: number; p50: number; p95: number; max: number };
  attempts: AttemptLogEntry[];
}

interface Scenario {
  id: string;
  title: string;
  expectedBehaviour: string;
  testFile: string;
  testName: string;
}

function AttemptOutcomeBadge({ outcome }: { outcome: "succeeded" | "rejected" | "unexpected_error" }) {
  if (outcome === "succeeded") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-success)]">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        Succeeded
      </span>
    );
  }
  if (outcome === "rejected") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-muted)]">
        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
        Rejected (expected)
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-danger)]">
      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
      Unexpected
    </span>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "danger" | "success" }) {
  const toneClass = tone === "danger" ? "text-[var(--color-danger)]" : tone === "success" ? "text-[var(--color-success)]" : "";
  return (
    <div className="rounded-md border border-[var(--color-border)] p-3">
      <p className="text-xs text-[var(--color-muted)]">{label}</p>
      <p className={`mt-1 font-mono text-xl font-semibold ${toneClass}`}>{value}</p>
    </div>
  );
}

export function LabPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const [seats, setSeats] = useState(10);
  const [attempts, setAttempts] = useState(30);
  const [logOpen, setLogOpen] = useState(false);

  const runMutation = useMutation({
    mutationFn: () => apiFetch<RunReport>("/lab/run", { method: "POST", body: { seats, attempts, ticketsPerAttempt: 1 } }),
  });

  const scenariosQuery = useQuery({
    queryKey: ["lab-scenarios"],
    queryFn: () => apiFetch<{ data: Scenario[] }>("/lab/scenarios"),
  });

  const report = runMutation.data;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="mb-2 flex items-center gap-2">
        <FlaskConical className="h-5 w-5 text-[var(--color-accent)]" aria-hidden="true" />
        <h1 className="font-display text-3xl">Reliability Lab</h1>
      </div>
      <p className="max-w-2xl text-[var(--color-muted)]">
        A real concurrency demonstration, not an animation. A run creates a disposable fixture
        event and fixture users, fires genuinely concurrent HTTP requests at this server's actual
        booking endpoint, measures the real responses, and deletes every fixture before showing
        you the result. Nothing here is precomputed.
      </p>

      <section className="mt-8 rounded-lg border border-[var(--color-border)] bg-[var(--color-paper-raised)] p-5">
        <h2 className="font-display text-xl">Run a live scenario</h2>
        <div className="mt-4 flex flex-wrap items-end gap-4">
          <label className="flex flex-col gap-1 text-sm">
            Seats available
            <input
              type="number"
              min={1}
              max={500}
              value={seats}
              onChange={(e) => setSeats(Number(e.target.value))}
              className="focus-ring w-28 rounded-md border border-[var(--color-border)] px-2 py-1.5"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Concurrent attempts
            <input
              type="number"
              min={1}
              max={300}
              value={attempts}
              onChange={(e) => setAttempts(Number(e.target.value))}
              className="focus-ring w-28 rounded-md border border-[var(--color-border)] px-2 py-1.5"
            />
          </label>
          <button
            type="button"
            disabled={!isAdmin || runMutation.isPending}
            onClick={() => {
              setLogOpen(false);
              runMutation.mutate();
            }}
            className="focus-ring rounded-md bg-[var(--color-accent)] px-5 py-2 font-medium text-[var(--color-accent-ink)] disabled:opacity-50"
          >
            {runMutation.isPending ? "Running…" : "Run now"}
          </button>
        </div>
        {!isAdmin && (
          <p className="mt-3 text-sm text-[var(--color-muted)]">
            Admin access is required to run a live scenario. Log in as the demo admin to try it.
          </p>
        )}
        {runMutation.isError && (
          <p role="alert" className="mt-3 text-sm text-[var(--color-danger)]">
            {runMutation.error instanceof ApiError ? runMutation.error.message : "The run failed unexpectedly."}
          </p>
        )}

        {report && (
          <div className="mt-6">
            <div className="mb-3 flex items-center gap-2">
              {report.overbookedTickets === 0 && report.dbConsistencyVerified ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-success-bg)] px-3 py-1 text-sm font-medium text-[var(--color-success)]">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  No overbooking. Database consistent.
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-danger-bg)] px-3 py-1 text-sm font-medium text-[var(--color-danger)]">
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                  Inconsistency detected - see below
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Requests attempted" value={String(report.attemptsRequested)} />
              <Stat label="Succeeded" value={String(report.succeeded)} tone="success" />
              <Stat label="Expected rejections" value={String(report.expectedRejections)} />
              <Stat
                label="Unexpected errors"
                value={String(report.unexpectedErrors)}
                tone={report.unexpectedErrors > 0 ? "danger" : undefined}
              />
              <Stat label="Tickets allocated" value={String(report.ticketsAllocated)} />
              <Stat label="Remaining inventory" value={String(report.remainingInventory)} />
              <Stat
                label="Overbooked tickets"
                value={String(report.overbookedTickets)}
                tone={report.overbookedTickets > 0 ? "danger" : "success"}
              />
              <Stat label="Duration" value={`${report.durationMs} ms`} />
            </div>
            <p className="mt-3 text-sm text-[var(--color-muted)]">
              Response time (ms) — min {report.responseTimeMs.min} · p50 {report.responseTimeMs.p50} · p95{" "}
              {report.responseTimeMs.p95} · max {report.responseTimeMs.max}
            </p>

            <div className="mt-5 border-t border-[var(--color-border)] pt-4">
              <button
                type="button"
                onClick={() => setLogOpen((open) => !open)}
                className="focus-ring flex items-center gap-1.5 text-sm font-medium text-ink/80 hover:text-ink"
                aria-expanded={logOpen}
              >
                <ChevronDown className={`h-4 w-4 transition-transform ${logOpen ? "rotate-180" : ""}`} aria-hidden="true" />
                {logOpen ? "Hide" : "Show"} the per-request log ({report.attempts.length} requests)
              </button>

              {logOpen && (
                <div className="mt-3 max-h-96 overflow-y-auto rounded-md border border-[var(--color-border)]">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead className="sticky top-0 bg-[var(--color-paper-raised)] text-xs text-[var(--color-muted)]">
                      <tr>
                        <th scope="col" className="px-3 py-2 font-medium">#</th>
                        <th scope="col" className="px-3 py-2 font-medium">HTTP status</th>
                        <th scope="col" className="px-3 py-2 font-medium">Outcome</th>
                        <th scope="col" className="px-3 py-2 font-medium">Error code</th>
                        <th scope="col" className="px-3 py-2 text-right font-medium">Latency</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.attempts.map((entry) => (
                        <tr key={entry.index} className="border-t border-[var(--color-border)]">
                          <td className="px-3 py-1.5 font-mono text-xs text-[var(--color-muted)]">{entry.index}</td>
                          <td className="px-3 py-1.5 font-mono text-xs">{entry.httpStatus}</td>
                          <td className="px-3 py-1.5">
                            <AttemptOutcomeBadge outcome={entry.outcome} />
                          </td>
                          <td className="px-3 py-1.5 font-mono text-xs text-[var(--color-muted)]">{entry.errorCode ?? "—"}</td>
                          <td className="px-3 py-1.5 text-right font-mono text-xs">{entry.latencyMs} ms</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      <section className="mt-10">
        <h2 className="font-display text-xl">Business-rule verification</h2>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Every scenario below is proven by a real, currently-passing test in this repository.
        </p>
        <ul className="mt-4 flex flex-col gap-2">
          {scenariosQuery.data?.data.map((scenario) => (
            <li key={scenario.id} className="rounded-md border border-[var(--color-border)] p-4">
              <p className="font-medium">{scenario.title}</p>
              <p className="mt-1 text-sm text-[var(--color-muted)]">{scenario.expectedBehaviour}</p>
              <a
                href={`${REPO_URL}/${scenario.testFile}`}
                target="_blank"
                rel="noreferrer"
                className="focus-ring mt-2 inline-flex items-center gap-1 font-mono text-xs text-[var(--color-accent)] underline"
              >
                {scenario.testFile}
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
