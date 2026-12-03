import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../app/generated/prisma/client.ts";

const phone = String(process.env.BOOTSTRAP_ADMIN_PHONE ?? "").trim();
if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
  console.error("Set BOOTSTRAP_ADMIN_PHONE to the verified account's E.164 phone, such as +9665XXXXXXXX.");
  process.exit(2);
}

const missing = ["DATABASE_HOST", "DATABASE_USER", "DATABASE_NAME"].filter((key) => !process.env[key]);
if (missing.length) {
  console.error(`Missing database configuration: ${missing.join(", ")}`);
  process.exit(2);
}

const adapter = new PrismaMariaDb({
  host: process.env.DATABASE_HOST,
  port: Number.parseInt(process.env.DATABASE_PORT || "3306", 10),
  user: process.env.DATABASE_USER,
  password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME,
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
