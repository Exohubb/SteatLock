/**
 * Business logic for registration and login: password hashing, uniqueness
 * enforcement and JWT issuance. Kept free of Express types so it can be
 * unit- and integration-tested without spinning up HTTP.
 */
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { Prisma, type PrismaClient, Role } from "@prisma/client";
import { env } from "../../config/env.js";
import { AppError } from "../../common/errors.js";
import type { LoginInput, RegisterInput } from "./auth.schemas.js";

const BCRYPT_ROUNDS = 10;

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

function toPublicUser(user: { id: string; email: string; name: string; role: Role }): AuthenticatedUser {
  return { id: user.id, email: user.email, name: user.name, role: user.role };
}

export function issueToken(user: AuthenticatedUser): string {
  return jwt.sign({ sub: user.id, role: user.role }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
  } as jwt.SignOptions);
}

/**
 * Registers a new customer account. Public registration can never create an
 * admin: the role is hard-coded here and is not accepted from the request.
 */
export async function registerUser(prisma: PrismaClient, input: RegisterInput) {
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

  try {
    const user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
        role: Role.CUSTOMER,
      },
    });

    const publicUser = toPublicUser(user);
    return { user: publicUser, token: issueToken(publicUser) };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw AppError.conflict("EMAIL_ALREADY_REGISTERED", "An account with this email already exists.");
    }
    throw error;
  }
}

export async function loginUser(prisma: PrismaClient, input: LoginInput) {
  const user = await prisma.user.findUnique({ where: { email: input.email } });

  // Deliberately the same error for "no such user" and "wrong password":
  // revealing which one is true would let an attacker enumerate accounts.
  const invalidCredentials = () => AppError.badRequest("INVALID_CREDENTIALS", "Invalid email or password.");

  if (!user) {
    throw invalidCredentials();
  }

  const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);
  if (!passwordMatches) {
    throw invalidCredentials();
  }

  const publicUser = toPublicUser(user);
  return { user: publicUser, token: issueToken(publicUser) };
}
