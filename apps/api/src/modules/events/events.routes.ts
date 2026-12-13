/**
 * HTTP routes for events. Validation happens here; business rules live in
 * events.service.ts.
 */
import { Router } from "express";
import { Role } from "@prisma/client";
import { prisma } from "../../common/prisma.js";
import { authenticate, requireRole } from "../../middleware/auth.js";
import {
  addSeatsSchema,
  createEventSchema,
  eventSearchQuerySchema,
  updateEventSchema,
} from "./events.schemas.js";
import {
  addSeats,
  createEvent,
  deleteEvent,
  getEventById,
  listEvents,
  updateEvent,
} from "./events.service.js";
import { bookTicketsSchema } from "../bookings/bookings.schemas.js";
import { bookTicketsIdempotent } from "../bookings/bookings.service.js";

export const eventsRouter = Router();

eventsRouter.post("/", authenticate, requireRole(Role.ADMIN), async (req, res, next) => {
  try {
    const input = createEventSchema.parse(req.body);
    const event = await createEvent(prisma, input);
    res.status(201).json(event);
  } catch (error) {
    next(error);
  }
});

// Registered before "/:id" so "/search" is never swallowed by the id route.
eventsRouter.get("/search", authenticate, async (req, res, next) => {
  try {
    const query = eventSearchQuerySchema.parse(req.query);
    const events = await listEvents(prisma, query);
    res.json({ data: events });
  } catch (error) {
    next(error);
  }
});

eventsRouter.get("/", authenticate, async (req, res, next) => {
  try {
    const query = eventSearchQuerySchema.parse(req.query);
    const events = await listEvents(prisma, query);
    res.json({ data: events });
  } catch (error) {
    next(error);
  }
});

eventsRouter.get("/:id", authenticate, async (req, res, next) => {
  try {
    const event = await getEventById(prisma, req.params.id as string);
    res.json(event);
  } catch (error) {
    next(error);
  }
});

eventsRouter.put("/:id", authenticate, requireRole(Role.ADMIN), async (req, res, next) => {
  try {
    const input = updateEventSchema.parse(req.body);
    const event = await updateEvent(prisma, req.params.id as string, input);
    res.json(event);
  } catch (error) {
    next(error);
  }
});

eventsRouter.delete("/:id", authenticate, requireRole(Role.ADMIN), async (req, res, next) => {
  try {
    await deleteEvent(prisma, req.params.id as string);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

eventsRouter.post("/:id/add-seats", authenticate, requireRole(Role.ADMIN), async (req, res, next) => {
  try {
    const input = addSeatsSchema.parse(req.body);
    const event = await addSeats(prisma, req.params.id as string, input);
    res.json(event);
  } catch (error) {
    next(error);
  }
});

eventsRouter.post("/:id/book", authenticate, async (req, res, next) => {
  try {
    const input = bookTicketsSchema.parse(req.body);
    const idempotencyKey = req.header("Idempotency-Key");
    const { booking, replayed } = await bookTicketsIdempotent(
      prisma,
      req.params.id as string,
      req.user!.sub,
      input,
      idempotencyKey,
    );
    if (replayed) {
      res.status(200).set("Idempotent-Replayed", "true").json(booking);
    } else {
      res.status(201).json(booking);
    }
  } catch (error) {
    next(error);
  }
});
