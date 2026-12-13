/**
 * A narrow, deliberately public surface for the landing page: a handful
 * of real upcoming events, no authentication required. Every other event
 * and booking endpoint still requires a valid token - this exists only
 * so a logged-out visitor sees the actual product instead of a blank
 * login form.
 */
import { Router } from "express";
import { prisma } from "../../common/prisma.js";
import { listEvents } from "../events/events.service.js";

export const publicRouter = Router();

const FEATURED_EVENT_LIMIT = 6;

publicRouter.get("/featured-events", async (_req, res, next) => {
  try {
    const events = await listEvents(prisma, {});
    res.json({ data: events.slice(0, FEATURED_EVENT_LIMIT) });
  } catch (error) {
    next(error);
  }
});
