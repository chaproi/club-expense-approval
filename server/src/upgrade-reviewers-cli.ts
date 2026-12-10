import { PrismaClient } from "@prisma/client";
import { upgradeOpenReviewers } from "./upgrade-reviewers.js";

const database = new PrismaClient();
try {
  const result = await upgradeOpenReviewers(
    database,
    process.env.FINAL_REVIEWER_EMAIL,
    process.argv.includes("--apply"),
  );
  console.log("Open reviewer upgrade:", JSON.stringify(result));
} catch {
  console.error(
    "Reviewer upgrade failed. Check explicit FINAL_REVIEWER_EMAIL and every open request assignment; no rows changed by this upgrade transaction.",
  );
  process.exitCode = 1;
} finally {
  await database.$disconnect();
}
