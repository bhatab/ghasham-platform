import { PrismaClient } from "@/app/generated/prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";

const globalForPrisma = global as unknown as {
  // Version the development singleton whenever the generated client shape changes.
  // This prevents Hot Reload from retaining a client created before new models or fields existed.
  prismaWithFreeContentV3: PrismaClient | undefined;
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

  const host = process.env.DATABASE_HOST;
  const localDatabase = host === "127.0.0.1" || host === "localhost" || host === "::1";
  const useTls = process.env.DATABASE_SSL === "true" ||
    (process.env.DATABASE_SSL !== "false" && process.env.ENVIRONMENT === "production" && !localDatabase);
  const configuredPool = Number(process.env.DB_POOL_SIZE);
  const connectionLimit = Number.isFinite(configuredPool) && configuredPool > 0
    ? Math.max(1, Math.min(30, Math.trunc(configuredPool)))
    : process.env.NODE_ENV === "production" ? 10 : 5;

  const adapter = new PrismaMariaDb({
    host,
    port: parseInt(process.env.DATABASE_PORT || "3306", 10),
    user: process.env.DATABASE_USER,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME,
    // Local Docker MariaDB is accessed over loopback; do not attempt TLS to it.
    // External databases must explicitly opt into verified TLS.
    ssl: useTls ? { rejectUnauthorized: true } : false,
    connectionLimit,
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
const prisma = globalForPrisma.prismaWithFreeContentV3 ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prismaWithFreeContentV3 = prisma;
}

export default prisma;
