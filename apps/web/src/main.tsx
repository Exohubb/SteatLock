import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "./lib/auth";
import App from "./App";
import "./styles/index.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 15_000,
      // Refetching on every window focus is surprising mid-interaction
      // (a cancel confirmation dialog can be yanked out from under a
      // click if a background refetch resolves at the wrong moment) and
      // is a known source of flakiness in automated browsers, which can
      // fire spurious focus/blur events during programmatic clicks.
      // Each mutation already invalidates exactly the queries it
      // affects, so this isn't needed for correctness.
      refetchOnWindowFocus: false,
    },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
