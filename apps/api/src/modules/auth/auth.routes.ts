/**
 * HTTP routes for registration and login. Validation happens here; all
 * business rules live in auth.service.ts.
 */
import { Router } from "express";
import { prisma } from "../../common/prisma.js";
import { loginSchema, registerSchema } from "./auth.schemas.js";
import { loginUser, registerUser } from "./auth.service.js";

export const authRouter = Router();

authRouter.post("/register", async (req, res, next) => {
  try {
    const input = registerSchema.parse(req.body);
    const result = await registerUser(prisma, input);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
});

authRouter.post("/login", async (req, res, next) => {
  try {
    const input = loginSchema.parse(req.body);
    const result = await loginUser(prisma, input);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});
