/** Shared MariaDB adapter for QA scripts; mirrors lib/prisma.ts without Next.js imports. */
import { readFileSync } from "node:fs";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../../app/generated/prisma/client.ts";

export function qaClient() {
  // `docker compose exec` starts a new process with the image/Compose environment,
  // not the variables exported later by docker/entrypoint.sh. Only the entrypoint
  // knows the generated MariaDB password, persisted in the QA project's own volume.
  if (process.env.GHASHAM_QA_INSTANCE !== "isolated-qa" ||
      process.env.NODE_ENV !== "production" ||
      (process.env.DATABASE_HOST && process.env.DATABASE_HOST !== "127.0.0.1") ||
      (process.env.DATABASE_NAME && process.env.DATABASE_NAME !== "ghasham")) {
    throw new Error("QA database access is permitted only in the isolated, local Docker QA instance.");
  }
  const password = readFileSync("/data/secrets/db-password", "utf8").trim();
  ensure(/^[a-f0-9]{48}$/u.test(password), "Missing or invalid private QA MariaDB credential.");
  const adapter = new PrismaMariaDb({
    host: "127.0.0.1",
    port: 3306,
    user: "ghasham",
    password,
    database: "ghasham",
    ssl: false,
    connectionLimit: 3,
  });
  return new PrismaClient({ adapter });
}

export function ensure(condition, message) {
  if (!condition) throw new Error(message);
}
