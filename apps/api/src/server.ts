/**
 * Process entry point: starts the HTTP server. All application wiring
 * lives in app.ts so it can be reused by tests.
 */
import { createApp } from "./app.js";
import { env } from "./config/env.js";

const app = createApp();

app.listen(env.PORT, () => {
  console.log(`SeatLock API listening on port ${env.PORT}`);
});
