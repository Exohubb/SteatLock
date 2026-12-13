/**
 * Login page. Includes a one-click demo credential fill so reviewers do
 * not need to hunt for login details.
 */
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { ApiError } from "../lib/api";
import { FormField, inputClass } from "../components/FormField";

export function LoginPage() {
  const { login, isLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const from = (location.state as { from?: string } | null)?.from ?? "/";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await login(email, password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not sign in. Please try again.");
    }
  }

  function fillDemo(role: "customer" | "admin") {
    if (role === "customer") {
      setEmail("demo@seatlock.dev");
      setPassword("DemoPassword123!");
    } else {
      setEmail("admin@seatlock.dev");
      setPassword("ChangeThisPassword123!");
    }
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-8 px-4 py-16 sm:px-6">
      <div>
        <h1 className="font-display text-3xl">Welcome back</h1>
        <p className="mt-1 text-[var(--color-muted)]">Sign in to discover and book events.</p>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-paper-raised)] p-3 text-sm">
        <span className="font-medium text-ink/80">Reviewer demo access:</span>
        <button type="button" onClick={() => fillDemo("customer")} className="focus-ring font-medium text-[var(--color-accent)] underline">
          Customer
        </button>
        <span className="text-[var(--color-muted)]">/</span>
        <button type="button" onClick={() => fillDemo("admin")} className="focus-ring font-medium text-[var(--color-accent)] underline">
          Admin
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
        <FormField label="Email" htmlFor="email">
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />
        </FormField>
        <FormField label="Password" htmlFor="password">
          <input
            id="password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />
        </FormField>

        {error && (
          <p role="alert" className="rounded-md bg-[var(--color-danger-bg)] px-3 py-2 text-sm text-[var(--color-danger)]">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="focus-ring rounded-md bg-[var(--color-accent)] px-4 py-2.5 font-medium text-[var(--color-accent-ink)] transition-opacity disabled:opacity-60"
        >
          {isLoading ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <p className="text-sm text-[var(--color-muted)]">
        New here?{" "}
        <Link to="/register" className="font-medium text-[var(--color-accent)] underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
