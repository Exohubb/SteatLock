/**
 * Routes for the Reliability Lab. Running a live scenario is admin-only
 * and carries its own strict rate limit (see app.ts); viewing the
 * scenario list only requires authentication.
 */
import { Router } from "express";
import { Role } from "@prisma/client";
import { prisma } from "../../common/prisma.js";
import { authenticate, requireRole } from "../../middleware/auth.js";
import { runScenarioSchema } from "./lab.schemas.js";
import { runScenario } from "./lab.service.js";
import { labScenarios } from "./lab.scenarios.js";

export const labRouter = Router();

labRouter.get("/scenarios", authenticate, (_req, res) => {
  res.json({ data: labScenarios });
});

labRouter.post("/run", authenticate, requireRole(Role.ADMIN), async (req, res, next) => {
  try {
    const input = runScenarioSchema.parse(req.body);
    const baseUrl = req.app.get("baseUrl") as string | undefined;
    if (!baseUrl) {
      throw new Error("baseUrl is not configured on the Express app; the lab cannot reach itself over HTTP.");
    }
    const report = await runScenario(prisma, baseUrl, input);
    res.json(report);
  } catch (error) {
    next(error);
  }
});
