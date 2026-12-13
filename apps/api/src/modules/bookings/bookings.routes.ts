/**
 * HTTP routes for bookings not scoped under an event.
 */
import { Router } from "express";
import { prisma } from "../../common/prisma.js";
import { authenticate } from "../../middleware/auth.js";
import { cancelBooking, listMyBookings } from "./bookings.service.js";

export const bookingsRouter = Router();

bookingsRouter.get("/me", authenticate, async (req, res, next) => {
  try {
    const bookings = await listMyBookings(prisma, req.user!.sub);
    res.json({ data: bookings });
  } catch (error) {
    next(error);
  }
});

bookingsRouter.post("/:id/cancel", authenticate, async (req, res, next) => {
  try {
    const booking = await cancelBooking(prisma, req.params.id as string, req.user!.sub);
    res.json(booking);
  } catch (error) {
    next(error);
  }
});
