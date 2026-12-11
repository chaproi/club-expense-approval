-- Commit enum additions separately before using the new values in constraints.
ALTER TYPE "ExpenseStatus" ADD VALUE 'PENDING_FINAL_REVIEW';
ALTER TYPE "RequestEventType" ADD VALUE 'PENDING_FINAL_REVIEW';
