import type { PrismaClient } from "@prisma/client";

/** Run after additive schema migration during a maintenance window. Never rewrites old events. */
export async function upgradeOpenReviewers(
  database: PrismaClient,
  finalEmail?: string,
  apply = false,
) {
  return database.$transaction(async (tx) => {
    await tx.$executeRaw`LOCK TABLE "ExpenseRequest" IN SHARE ROW EXCLUSIVE MODE`;
    const open = await tx.expenseRequest.findMany({
      where: {
        finalReviewerId: null,
        status: { in: ["SUBMITTED", "RETURNED"] },
      },
      select: {
        id: true,
        requesterId: true,
        assignedReviewerId: true,
        assignedReviewer: { select: { role: true } },
      },
    });
    if (!open.length) {
      if (apply)
        await tx.$executeRaw`ALTER TABLE "ExpenseRequest" VALIDATE CONSTRAINT "ExpenseRequest_open_reviewers_check"`;
      return { candidates: 0, updated: 0, dryRun: !apply };
    }
    const email = finalEmail?.trim().toLowerCase();
    const final = email
      ? await tx.user.findUnique({
          where: { email, role: "REVIEWER" },
          select: { id: true },
        })
      : null;
    if (
      !final ||
      open.some(
        (row) =>
          row.requesterId === final.id ||
          row.assignedReviewerId === final.id ||
          row.requesterId === row.assignedReviewerId ||
          row.assignedReviewer.role !== "REVIEWER",
      )
    ) {
      throw new Error(
        "Open request upgrade requires an explicit distinct REVIEWER for every request. No rows changed.",
      );
    }
    // SQL deliberately preserves updatedAt, revision, owner, initial assignment, fields and history.
    const updated = apply
      ? await tx.$executeRaw`
      UPDATE "ExpenseRequest" SET "finalReviewerId" = ${final.id}, "currentStage" = 1
      WHERE "finalReviewerId" IS NULL AND "status" IN ('SUBMITTED','RETURNED')`
      : 0;
    if (apply)
      await tx.$executeRaw`ALTER TABLE "ExpenseRequest" VALIDATE CONSTRAINT "ExpenseRequest_open_reviewers_check"`;
    return { candidates: open.length, updated, dryRun: !apply };
  });
}

export async function assertNoLegacyOpenRequests(database: PrismaClient) {
  const remaining = await database.expenseRequest.count({
    where: { finalReviewerId: null, status: { in: ["SUBMITTED", "RETURNED"] } },
  });
  if (remaining)
    throw new Error(
      "Unupgraded open requests exist. Run the reviewed reviewer upgrade before starting the final release.",
    );
}
