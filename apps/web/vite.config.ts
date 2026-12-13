import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:4000",
    },
  },
  // Used by `vite preview` (and by the Playwright E2E suite, which builds
  // and previews the production bundle rather than the dev server - see
  // playwright.config.ts for why). Vite does not inherit server.proxy
  // here automatically; it needs its own entry.
  preview: {
    port: 4173,
    proxy: {
      "/api": "http://localhost:4000",
    },
  },
});
