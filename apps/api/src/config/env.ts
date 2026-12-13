/**
 * Loads and validates process environment variables once at startup, so a
 * missing or malformed configuration value fails fast with a clear message
 * instead of causing confusing errors deep inside the request lifecycle.
 */
import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  JWT_SECRET: z.string().min(16, "JWT_SECRET must be at least 16 characters"),
  JWT_EXPIRES_IN: z.string().default("2h"),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  ADMIN_BOOTSTRAP_EMAIL: z.string().optional().default(""),
  ADMIN_BOOTSTRAP_PASSWORD: z.string().optional().default(""),
  // Set to "true" only when this process genuinely runs behind a reverse
  // proxy on the same trusted host (see server.ts). Left off by default
  // so a misconfigured deployment doesn't silently start trusting a
  // client-supplied X-Forwarded-For header.
  TRUST_PROXY: z
    .string()
    .optional()
    .default("false")
    .transform((v) => v === "true"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  // Fail fast and loudly: a misconfigured server should never start.
  console.error("Invalid environment configuration:", parsed.error.flatten().fieldErrors);
  throw new Error("Invalid environment configuration. See logged details above.");
}

export const env = parsed.data;
