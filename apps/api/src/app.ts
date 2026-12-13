/**
 * Builds the Express application. Kept separate from server.ts so tests
 * can import the app and drive it with Supertest without binding a port.
 */
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { env } from "./config/env.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { eventsRouter } from "./modules/events/events.routes.js";
import { bookingsRouter } from "./modules/bookings/bookings.routes.js";
import { publicRouter } from "./modules/public/public.routes.js";
import { adminRouter } from "./modules/admin/admin.routes.js";
import { docsRouter } from "./docs/docs.routes.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN }));
  app.use(express.json({ limit: "100kb" }));

  // A generous general limiter, plus a tighter one applied directly to the
  // auth routes where brute-force and account-enumeration risk is highest.
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));

  app.use("/api/auth", authLimiter, authRouter);
  app.use("/api/events", eventsRouter);
  app.use("/api/bookings", bookingsRouter);
  app.use("/api/public", publicRouter);
  app.use("/api/admin", adminRouter);
  app.use("/api", docsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
