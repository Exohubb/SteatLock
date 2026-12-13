/**
 * Safely creates the first admin account from environment variables. This
 * is the only way an admin account can be created: public registration
 * (see auth.service.ts) always creates a CUSTOMER and never accepts a
 * role from the request body. Run with: npm run bootstrap:admin
 *
 * Idempotent: running it again when the account already exists does
 * nothing and exits cleanly, so it is safe to include in a deploy script.
 */
import "dotenv/config";
import bcrypt from "bcrypt";
import { PrismaClient, Role } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const email = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD;

  if (!email || !password) {
    console.error("Set ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD before running this script.");
    process.exitCode = 1;
    return;
  }

  if (password.length < 8) {
    console.error("ADMIN_BOOTSTRAP_PASSWORD must be at least 8 characters.");
    process.exitCode = 1;
    return;
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`An account for ${email} already exists (role: ${existing.role}). Nothing to do.`);
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  await prisma.user.create({
    data: { email, name: "SeatLock Admin", passwordHash, role: Role.ADMIN },
  });

  console.log(`Admin account created for ${email}.`);
}

main()
  .catch((error) => {
    console.error("Failed to bootstrap admin account:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
