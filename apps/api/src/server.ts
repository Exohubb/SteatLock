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

app.listen(env.PORT, () => {
  console.log(`SeatLock API listening on port ${env.PORT}`);
});
