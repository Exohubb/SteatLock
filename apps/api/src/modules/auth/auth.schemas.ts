/**
 * Request validation schemas for the auth module. `.strict()` rejects any
 * unknown field in the request body - this is what stops a client from
 * smuggling a `role: "ADMIN"` field into a registration request.
 */
import { z } from "zod";

export const registerSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(120),
    email: z.string().trim().toLowerCase().email("A valid email is required"),
    password: z.string().min(8, "Password must be at least 8 characters").max(200),
  })
  .strict();

export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email("A valid email is required"),
    password: z.string().min(1, "Password is required"),
  })
  .strict();

export type LoginInput = z.infer<typeof loginSchema>;
