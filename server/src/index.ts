import { resolve } from "node:path";
import { PrismaClient } from "@prisma/client";
import { createApp } from "./app.js";
import { assertNoLegacyOpenRequests } from "./upgrade-reviewers.js";

const maintenanceMode = process.env.MAINTENANCE_MODE === "true";
const origin = process.env.APP_ORIGIN;
if (!origin || (!maintenanceMode && !process.env.DATABASE_URL)) {
  throw new Error("Set APP_ORIGIN and, outside maintenance mode, DATABASE_URL before starting the server.");
}

const appOrigin = new URL(origin).origin;
if (!/^https?:\/\//.test(appOrigin) || appOrigin !== origin) {
  throw new Error("APP_ORIGIN must be an HTTP(S) origin without a trailing slash.");
}

// Maintenance must start even when the database or Final schema is unavailable.
// Normal startup remains fail-closed: both guards complete before app.listen.
const database = maintenanceMode ? undefined : new PrismaClient();
if (database) {
  await database.$connect();
  await assertNoLegacyOpenRequests(database);
}

const port = Number(process.env.PORT ?? "3000");
const app = database ? createApp({
  database,
  appOrigin,
  defaultReviewerEmail: process.env.DEFAULT_REVIEWER_EMAIL,
  finalReviewerEmail: process.env.FINAL_REVIEWER_EMAIL,
  webRoot: resolve("dist/client"),
}) : createApp({ appOrigin, maintenanceMode: true });
const server = app.listen(port, () => console.log(`API listening on port ${port}`));

let stopping = false;
function shutdown() {
  if (stopping) return;
  stopping = true;
  server.close(error => {
    if (error) {
      console.error("HTTP server shutdown failed.");
      process.exitCode = 1;
    }
    void database?.$disconnect().catch(() => {
      console.error("Database shutdown failed.");
      process.exitCode = 1;
    });
  });
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
