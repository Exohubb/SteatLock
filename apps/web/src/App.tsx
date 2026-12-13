import { Routes, Route } from "react-router-dom";
import { NavBar } from "./components/NavBar";
import { ProtectedRoute, AdminRoute } from "./components/ProtectedRoute";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { EventsPage } from "./pages/EventsPage";
import { EventDetailPage } from "./pages/EventDetailPage";
import { MyBookingsPage } from "./pages/MyBookingsPage";
import { AdminEventsPage } from "./pages/admin/AdminEventsPage";
import { AdminEventFormPage } from "./pages/admin/AdminEventFormPage";

export default function App() {
  return (
    <div className="min-h-screen bg-[var(--color-paper)] text-[var(--color-ink)]">
      <NavBar />
      <main>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<EventsPage />} />
            <Route path="/events/:id" element={<EventDetailPage />} />
            <Route path="/bookings" element={<MyBookingsPage />} />
          </Route>

          <Route element={<AdminRoute />}>
            <Route path="/admin" element={<AdminEventsPage />} />
            <Route path="/admin/events/new" element={<AdminEventFormPage mode="create" />} />
            <Route path="/admin/events/:id/edit" element={<AdminEventFormPage mode="edit" />} />
          </Route>
        </Routes>
      </main>
    </div>
  );
}
