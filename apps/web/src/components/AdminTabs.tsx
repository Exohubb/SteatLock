import { NavLink } from "react-router-dom";

const tabClass = ({ isActive }: { isActive: boolean }) =>
  `px-3 py-1.5 text-sm font-medium rounded-md focus-ring ${
    isActive ? "bg-ink text-paper" : "text-ink/70 hover:bg-ink/5"
  }`;

export function AdminTabs() {
  return (
    <nav aria-label="Admin sections" className="mb-6 flex w-fit gap-1 rounded-lg border border-[var(--color-border)] p-1">
      <NavLink to="/admin" end className={tabClass}>
        Overview
      </NavLink>
      <NavLink to="/admin/events" className={tabClass}>
        Events
      </NavLink>
    </nav>
  );
}
