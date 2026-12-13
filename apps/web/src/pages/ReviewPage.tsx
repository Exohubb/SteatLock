/**
 * The Assessment Review Portal: quick links for a reviewer, and a
 * requirement-to-evidence traceability table generated from a real test
 * run and real git history (scripts/generate-review-data.mjs), not
 * hand-maintained claims. Public - a reviewer should not need an account
 * to see this.
 */
import { useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  XCircle,
  HelpCircle,
  ExternalLink,
  Ticket,
  LayoutDashboard,
  FlaskConical,
  BookOpen,
  Code2,
  FileText,
  ScrollText,
  Bot,
} from "lucide-react";

const REPO = "https://github.com/Exohubb/SteatLock";

interface Requirement {
  id: string;
  category: string;
  requirement: string;
  implementation: string[];
  testFile: string;
  testTag: string;
  status: "verified" | "test-failing" | "no-matching-test-found";
  commit: { sha: string; date: string; message: string } | null;
}

interface ReviewData {
  generatedAt: string;
  repositoryHeadCommit: string;
  testSummary: { numTotalTests: number; numPassedTests: number; numFailedTests: number };
  requirements: Requirement[];
}

const QUICK_LINKS = [
  { label: "Customer demo", href: "/", icon: Ticket, external: false },
  { label: "Admin demo", href: "/login", icon: LayoutDashboard, external: false },
  { label: "Reliability Lab", href: "/lab", icon: FlaskConical, external: false },
  { label: "API documentation", href: "/api/docs/", icon: BookOpen, external: true },
  { label: "GitHub repository", href: REPO, icon: Code2, external: true },
  { label: "Test report", href: `${REPO}/blob/main/reports/test-report.md`, icon: FileText, external: true },
  { label: "Engineering decisions", href: `${REPO}/blob/main/docs/engineering-decisions.md`, icon: ScrollText, external: true },
  { label: "My AI Usage", href: `${REPO}#my-ai-usage`, icon: Bot, external: true },
];

function StatusBadge({ status }: { status: Requirement["status"] }) {
  if (status === "verified") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-success-bg)] px-2.5 py-1 text-xs font-medium text-[var(--color-success)]">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        Verified
      </span>
    );
  }
  if (status === "test-failing") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-danger-bg)] px-2.5 py-1 text-xs font-medium text-[var(--color-danger)]">
        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
        Test failing
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-stone-200 px-2.5 py-1 text-xs font-medium text-stone-600">
      <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
      No matching test
    </span>
  );
}

export function ReviewPage() {
  const dataQuery = useQuery({
    queryKey: ["review-data"],
    queryFn: async () => {
      const res = await fetch("/review-data.json");
      if (!res.ok) throw new Error("review-data.json not found");
      return (await res.json()) as ReviewData;
    },
  });

  const data = dataQuery.data;
  const categories = data ? Array.from(new Set(data.requirements.map((r) => r.category))) : [];

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-3xl">Assessment Review Portal</h1>
      <p className="mt-1 max-w-2xl text-[var(--color-muted)]">
        Direct access to everything, and a requirement-to-evidence map generated from a real test
        run and real git history - not hand-written claims.
      </p>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {QUICK_LINKS.map(({ label, href, icon: Icon, external }) => (
          <a
            key={label}
            href={href}
            target={external ? "_blank" : undefined}
            rel={external ? "noreferrer" : undefined}
            className="focus-ring flex flex-col items-start gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-paper-raised)] p-4 hover:shadow-sm"
          >
            <Icon className="h-5 w-5 text-[var(--color-accent)]" aria-hidden="true" />
            <span className="text-sm font-medium">{label}</span>
          </a>
        ))}
      </div>

      {dataQuery.isLoading && <p className="mt-10 text-[var(--color-muted)]">Loading review data…</p>}

      {dataQuery.isError && (
        <div className="mt-10 rounded-lg border border-[var(--color-danger-bg)] bg-[var(--color-danger-bg)] p-6 text-[var(--color-danger)]">
          review-data.json could not be loaded. Run <code className="font-mono">npm run review:build</code> from the
          repository root to generate it.
        </div>
      )}

      {data && (
        <>
          <div className="mt-10 flex flex-wrap items-center gap-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-paper-raised)] p-4 text-sm">
            <span>
              <strong className="font-mono">{data.testSummary.numPassedTests}</strong> /{" "}
              <strong className="font-mono">{data.testSummary.numTotalTests}</strong> tests passing
            </span>
            <span className="text-[var(--color-muted)]">
              Generated {new Date(data.generatedAt).toLocaleString()} at commit{" "}
              <a
                href={`${REPO}/commit/${data.repositoryHeadCommit}`}
                target="_blank"
                rel="noreferrer"
                className="font-mono underline"
              >
                {data.repositoryHeadCommit}
              </a>
            </span>
          </div>

          {categories.map((category) => (
            <section key={category} className="mt-10">
              <h2 className="font-display text-xl">{category}</h2>
              <div className="mt-3 flex flex-col gap-2">
                {data.requirements
                  .filter((r) => r.category === category)
                  .map((req) => (
                    <div key={req.id} className="rounded-md border border-[var(--color-border)] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs text-[var(--color-muted)]">{req.id}</span>
                        <StatusBadge status={req.status} />
                      </div>
                      <p className="mt-1 font-medium">{req.requirement}</p>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                        <a
                          href={`${REPO}/blob/main/${req.testFile}`}
                          target="_blank"
                          rel="noreferrer"
                          className="focus-ring inline-flex items-center gap-1 font-mono text-[var(--color-accent)] underline"
                        >
                          {req.testFile}
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                        {req.implementation.map((file) => (
                          <a
                            key={file}
                            href={`${REPO}/blob/main/${file}`}
                            target="_blank"
                            rel="noreferrer"
                            className="focus-ring inline-flex items-center gap-1 font-mono text-[var(--color-muted)] underline"
                          >
                            {file}
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        ))}
                      </div>
                      {req.commit && (
                        <p className="mt-2 text-xs text-[var(--color-muted)]">
                          Most recently touched by{" "}
                          <a
                            href={`${REPO}/commit/${req.commit.sha}`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-mono underline"
                          >
                            {req.commit.sha}
                          </a>{" "}
                          ({req.commit.date}) — {req.commit.message}
                        </p>
                      )}
                    </div>
                  ))}
              </div>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
