/**
 * Admin-only aggregate endpoints.
 */
import { Router } from "express";
import { Role } from "@prisma/client";
import { prisma } from "../../common/prisma.js";
import { authenticate, requireRole } from "../../middleware/auth.js";
import { getOverview } from "./admin.service.js";

export const adminRouter = Router();

adminRouter.get("/overview", authenticate, requireRole(Role.ADMIN), async (_req, res, next) => {
  try {
    const overview = await getOverview(prisma);
    res.json(overview);
  } catch (error) {
    next(error);
  }
});
