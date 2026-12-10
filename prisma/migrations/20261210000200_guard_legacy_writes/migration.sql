-- Existing open rows are validated after the guarded backfill. From this commit,
-- old application instances cannot insert new single-stage open requests.
ALTER TABLE "ExpenseRequest" ADD CONSTRAINT "ExpenseRequest_open_reviewers_check"
CHECK ("status" IN ('APPROVED','REJECTED') OR "finalReviewerId" IS NOT NULL) NOT VALID;
