import { PrismaClient } from "@/app/generated/prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";

const globalForPrisma = global as unknown as {
  // Version the development singleton whenever the generated client shape changes.
  // This prevents Hot Reload from retaining a client created before new models or fields existed.
  prismaWithTrainingTests: PrismaClient | undefined;
};

/**
 * Creates and configures a new Prisma Client instance with the MariaDB adapter.
 *
 * @returns {PrismaClient} A configured Prisma Client instance.
 */
const createPrismaClient = (): PrismaClient => {
  if (
    !process.env.DATABASE_HOST ||
    !process.env.DATABASE_USER ||
    !process.env.DATABASE_NAME
  ) {
    console.warn("Database environment variables are missing!");
  }

  const adapter = new PrismaMariaDb({
    host: process.env.DATABASE_HOST,
    port: parseInt(process.env.DATABASE_PORT || "3306", 10),
    user: process.env.DATABASE_USER,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME,
    ssl:
      process.env.ENVIRONMENT === "production"
        ? { rejectUnauthorized: true }
        : false,
    connectionLimit: process.env.ENVIRONMENT === "production" ? 15 : 5,
  });

  return new PrismaClient({
    adapter,
    log:
      process.env.NODE_ENV === "development"
        ? ["query", "error", "warn"]
        : ["error"],
  });
};

/**
 * Prisma Client Singleton Instance.
 *
 * This pattern ensures that only one database connection pool is created
 * during development hot-reloading (Fast Refresh), preventing connection limit exhaustion.
 */
const prisma = globalForPrisma.prismaWithTrainingTests ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prismaWithTrainingTests = prisma;
}

export default prisma;
