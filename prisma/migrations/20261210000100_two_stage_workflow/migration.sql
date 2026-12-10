BEGIN;
ALTER TABLE "ExpenseRequest"
  ADD COLUMN "finalReviewerId" TEXT,
  ADD COLUMN "currentStage" INTEGER NOT NULL DEFAULT 1,
  ADD CONSTRAINT "ExpenseRequest_finalReviewerId_fkey" FOREIGN KEY ("finalReviewerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "ExpenseRequest_stage_check" CHECK ("currentStage" IN (1,2)),
  ADD CONSTRAINT "ExpenseRequest_distinct_reviewers_check" CHECK (
    "finalReviewerId" IS NULL OR
    ("finalReviewerId" <> "assignedReviewerId" AND "finalReviewerId" <> "requesterId" AND "assignedReviewerId" <> "requesterId")),
  ADD CONSTRAINT "ExpenseRequest_pending_stage_check" CHECK (
    "status" <> 'PENDING_FINAL_REVIEW' OR ("currentStage" = 2 AND "finalReviewerId" IS NOT NULL)),
  ADD CONSTRAINT "ExpenseRequest_submitted_stage_check" CHECK ("status" <> 'SUBMITTED' OR "currentStage" = 1),
  ADD CONSTRAINT "ExpenseRequest_final_approval_check" CHECK (
    "finalReviewerId" IS NULL OR "status" <> 'APPROVED' OR "currentStage" = 2);
CREATE INDEX "ExpenseRequest_finalReviewerId_createdAt_id_idx" ON "ExpenseRequest"("finalReviewerId", "createdAt", "id");
ALTER TABLE "RequestEvent" ADD COLUMN "stage" INTEGER, ADD COLUMN "revision" INTEGER,
  ADD CONSTRAINT "RequestEvent_stage_revision_check" CHECK (
    ("stage" IS NULL AND "revision" IS NULL) OR ("stage" IN (1,2) AND "revision" >= 0 AND "stage" IS NOT NULL AND "revision" IS NOT NULL));
CREATE UNIQUE INDEX "RequestEvent_requestId_revision_key" ON "RequestEvent"("requestId", "revision");
COMMIT;
