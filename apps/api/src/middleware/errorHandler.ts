/**
 * Central error-handling middleware. Every error in the application,
 * expected or not, is funneled here so the client always receives the same
 * response shape and never sees a stack trace or internal database detail.
 */
import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { AppError } from "../common/errors.js";

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _next: NextFunction,
) {
  if (err instanceof AppError) {
    return res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details },
    });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "The request body failed validation.",
        details: err.issues.map((issue) => ({ path: issue.path, message: issue.message })),
      },
    });
  }

  // Unexpected error: log it for diagnosis, but never leak internals to the client.
  console.error("Unexpected error:", err);
  return res.status(500).json({
    error: { code: "INTERNAL_SERVER_ERROR", message: "Something went wrong. Please try again." },
  });
}

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({
    error: { code: "NOT_FOUND", message: `No route matches ${req.method} ${req.path}.` },
  });
}
