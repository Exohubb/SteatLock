/**
 * Process entry point: starts the HTTP server. All application wiring
 * lives in app.ts so it can be reused by tests.
 */
import { createApp } from "./app.js";
import { env } from "./config/env.js";

const app = createApp();

// The Reliability Lab fires genuine HTTP requests at this server's own
// booking endpoint rather than calling the service layer directly, so it
// needs to know where it's actually listening.
app.set("baseUrl", `http://127.0.0.1:${env.PORT}`);

// In production this process sits behind a reverse proxy (nginx) on the
// same host. Without this, every request's req.ip would resolve to the
// proxy's own loopback address, not the real client - which would make
// express-rate-limit key every visitor together under one shared bucket
// instead of limiting each client independently. `1` trusts exactly one
// hop (the local reverse proxy), not an arbitrary chain of forwarders.
if (env.TRUST_PROXY) {
  app.set("trust proxy", 1);
}

app.listen(env.PORT, () => {
  console.log(`SeatLock API listening on port ${env.PORT}`);
});
