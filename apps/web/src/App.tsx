import { Routes, Route } from "react-router-dom";
import { NavBar } from "./components/NavBar";
import { ProtectedRoute, AdminRoute } from "./components/ProtectedRoute";
import { useAuth } from "./lib/auth";
import { LandingPage } from "./pages/LandingPage";
import { LabPage } from "./pages/LabPage";
import { ReviewPage } from "./pages/ReviewPage";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { EventsPage } from "./pages/EventsPage";
import { EventDetailPage } from "./pages/EventDetailPage";
import { MyBookingsPage } from "./pages/MyBookingsPage";
import { AdminOverviewPage } from "./pages/admin/AdminOverviewPage";
import { AdminEventsPage } from "./pages/admin/AdminEventsPage";
import { AdminEventFormPage } from "./pages/admin/AdminEventFormPage";

// The root route shows the public landing page to a logged-out visitor
// and the event discovery page to a logged-in user, rather than bouncing
// everyone straight to a login form.
function HomeRoute() {
  const { user } = useAuth();
  return user ? <EventsPage /> : <LandingPage />;
}

export default function App() {
  return (
    <div className="min-h-screen bg-[var(--color-paper)] text-[var(--color-ink)]">
      <NavBar />
      <main>
        <Routes>
          <Route path="/" element={<HomeRoute />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/review" element={<ReviewPage />} />

          <Route element={<ProtectedRoute />}>
            <Route path="/events/:id" element={<EventDetailPage />} />
            <Route path="/bookings" element={<MyBookingsPage />} />
            <Route path="/lab" element={<LabPage />} />
          </Route>

          <Route element={<AdminRoute />}>
            <Route path="/admin" element={<AdminOverviewPage />} />
            <Route path="/admin/events" element={<AdminEventsPage />} />
            <Route path="/admin/events/new" element={<AdminEventFormPage mode="create" />} />
            <Route path="/admin/events/:id/edit" element={<AdminEventFormPage mode="edit" />} />
          </Route>
        </Routes>
      </main>
    </div>
  );
}
