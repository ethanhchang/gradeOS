import "server-only";
import { PrismaClient } from "@prisma/client";

const g = globalThis as unknown as { __gradeosPrisma?: PrismaClient };

export const prisma: PrismaClient = g.__gradeosPrisma ?? new PrismaClient({ log: ["error"] });
if (process.env.NODE_ENV !== "production") g.__gradeosPrisma = prisma;
