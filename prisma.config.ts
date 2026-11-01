import { config as loadEnv } from "dotenv";
import { defineConfig } from "prisma/config";

// Prisma CLI does not load Next.js-style .env.local automatically.
// Load local overrides first, then .env, while preserving any variables
// already supplied by the process/hosting environment.
loadEnv({ path: [".env.local", ".env"], quiet: true });

export default defineConfig({
  schema: "./prisma/schema.prisma",
  datasource: {
    // `prisma generate` does not require a database connection. Using
    // process.env directly lets generation/install succeed without secrets;
    // commands that actually access the database still require DATABASE_URL.
    url: process.env.DATABASE_URL!,
  },
});
