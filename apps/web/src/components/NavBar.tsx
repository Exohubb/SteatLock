import { NavLink } from "react-router-dom";
import { Ticket, LayoutDashboard, LogOut, FlaskConical } from "lucide-react";
import { useAuth } from "../lib/auth";

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `px-3 py-2 text-sm font-medium rounded-md transition-colors focus-ring ${
    isActive ? "bg-ink text-paper" : "text-ink/80 hover:bg-ink/5"
  }`;

export function NavBar() {
  const { user, logout } = useAuth();

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--color-border)] bg-[var(--color-paper-raised)]/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-y-2 px-4 py-3 sm:flex-nowrap sm:px-6">
        <NavLink to="/" className="flex items-center gap-2 font-display text-xl tracking-tight">
          <Ticket className="h-5 w-5 text-[var(--color-accent)]" aria-hidden="true" />
          SeatLock
        </NavLink>

        {user && (
          <nav className="flex w-full flex-wrap items-center justify-end gap-1 sm:w-auto sm:flex-nowrap sm:gap-2" aria-label="Primary">
            <NavLink to="/" end className={linkClass}>
              Discover
            </NavLink>
            <NavLink to="/bookings" className={linkClass}>
              My Bookings
            </NavLink>
            <NavLink to="/lab" className={linkClass}>
              <span className="inline-flex items-center gap-1">
                <FlaskConical className="h-4 w-4" aria-hidden="true" />
                Lab
              </span>
            </NavLink>
            {user.role === "ADMIN" && (
              <NavLink to="/admin" className={linkClass}>
                <span className="inline-flex items-center gap-1">
                  <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                  Admin
                </span>
              </NavLink>
            )}
            <NavLink
              to="/review"
              className="focus-ring rounded-md border border-[var(--color-border)] px-2.5 py-1.5 text-xs font-semibold text-ink/80 underline decoration-ink/30 underline-offset-2 hover:bg-ink/5 hover:text-ink"
            >
              Review portal
            </NavLink>
            <span className="ml-2 hidden text-sm font-medium text-ink/70 sm:inline">{user.name}</span>
            <button
              type="button"
              onClick={logout}
              className="focus-ring ml-1 inline-flex items-center gap-1 rounded-md px-3 py-2 text-sm font-medium text-ink/80 hover:bg-ink/5"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Log out</span>
            </button>
          </nav>
        )}

        {!user && (
          <nav className="flex items-center gap-1 sm:gap-2" aria-label="Primary">
            <NavLink
              to="/review"
              className="focus-ring rounded-md border border-[var(--color-border)] px-2.5 py-1.5 text-xs font-semibold text-ink/80 underline decoration-ink/30 underline-offset-2 hover:bg-ink/5 hover:text-ink"
            >
              Review portal
            </NavLink>
            <NavLink to="/login" className={linkClass}>
              Log in
            </NavLink>
            <NavLink
              to="/register"
              className="focus-ring rounded-md bg-[var(--color-accent)] px-3 py-2 text-sm font-medium text-[var(--color-accent-ink)]"
            >
              Create account
            </NavLink>
          </nav>
        )}
      </div>
    </header>
  );
}
