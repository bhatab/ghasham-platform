import { readFileSync } from "node:fs";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../app/generated/prisma/client.ts";

const phone = String(process.env.BOOTSTRAP_ADMIN_PHONE ?? "").trim();
if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
  console.error("Set BOOTSTRAP_ADMIN_PHONE to the verified account's E.164 phone, such as +9665XXXXXXXX.");
  process.exit(2);
}

// The production entrypoint creates private MariaDB credentials at runtime;
// they intentionally are not injected through Compose. Read the persistent
// secret from the app data volume so this one-time command uses the same DB.
let databasePassword = process.env.DATABASE_PASSWORD;
if (!databasePassword) {
  try { databasePassword = readFileSync("/data/secrets/db-password", "utf8").trim(); }
  catch { /* The validation below reports a safe actionable message. */ }
}
const database = {
  host: process.env.DATABASE_HOST || "127.0.0.1",
  port: Number.parseInt(process.env.DATABASE_PORT || "3306", 10),
  user: process.env.DATABASE_USER || "ghasham",
  password: databasePassword,
  name: process.env.DATABASE_NAME || "ghasham",
};
const missing = [!database.password && "database password in /data/secrets/db-password", !database.host && "DATABASE_HOST", !database.user && "DATABASE_USER", !database.name && "DATABASE_NAME"].filter(Boolean);
if (missing.length) {
  console.error(`Missing database configuration: ${missing.join(", ")}. Make sure the platform container has completed its first startup.`);
  process.exit(2);
}

const adapter = new PrismaMariaDb({
  host: database.host,
  port: database.port,
  user: database.user,
  password: database.password,
  database: database.name,
  ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : false,
  connectionLimit: 1,
});
const prisma = new PrismaClient({ adapter });

try {
  const [lock] = await prisma.$queryRaw`SELECT GET_LOCK('ghasham-bootstrap-first-admin', 10) AS acquired`;
  if (Number(lock?.acquired) !== 1) throw new Error("COULD_NOT_LOCK");
  let result;
  try {
    result = await prisma.$transaction(async (tx) => {
      const admins = await tx.user.count({ where: { isAdmin: true } });
      if (admins > 0) throw new Error("ADMIN_ALREADY_EXISTS");

      const account = await tx.user.findUnique({
        where: { phone },
        select: { id: true, isActive: true, deletionScheduledFor: true },
      });
      if (!account || !account.isActive || account.deletionScheduledFor) throw new Error("ACCOUNT_NOT_READY");

      await tx.user.update({
        where: { id: account.id },
        data: { isAdmin: true, permissions: "0", mustChangePassword: false },
      });
      return account.id;
    });
  } finally {
    await prisma.$queryRaw`SELECT RELEASE_LOCK('ghasham-bootstrap-first-admin')`;
  }
  console.log(`First administrator enabled for the verified account (id: ${result}). Remove this bootstrap script from operational use after setup.`);
} catch (error) {
  const messages = {
    ADMIN_ALREADY_EXISTS: "An administrator already exists; no account was changed.",
    ACCOUNT_NOT_READY: "No active, non-deletion-scheduled account matches that phone. Register and verify it first.",
    COULD_NOT_LOCK: "Could not acquire the bootstrap lock; retry once the other setup command finishes.",
  };
  console.error(messages[error instanceof Error ? error.message : ""] ?? "Bootstrap failed; no administrator was granted.");
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
