# Final workflow release and recovery

10 December 2026. Implementation candidate; this document is not a production execution receipt. Refs #38/#37. Review actual source, CI and this procedure before the main release.

## Review and deployment order

1. Refresh staging/sprint-3 by fast-forward from accepted main only after verifying it has no unique commits. Review the bounded Final feature PR into staging, including the contract/design commit, preserved RED, implementation and actual GREEN results. Independent review remains pending until a real reviewer supplies it.
2. Run staging build/regression/browser/Docker CI. Use a separately reviewed release PR into main. Preserve the immutable release commit/tag; do not rewrite prior sprint/lab evidence or silently replace the assessed version.
3. Confirm that the live database has both configured seeded REVIEWER accounts, reviewer1@example.test and reviewer2@example.test. Every open request's initial reviewer must differ from reviewer2 and its requester. No production database check is claimed in the local evidence. If not valid, resolve a reviewed assignment policy before release; the upgrade deliberately fails instead of choosing another reviewer.
4. Existing main pipeline runs reusable CI, builds/pushes the image, then deploys that new image in MAINTENANCE_MODE=true using the existing DATABASE_URL and correct APP_ORIGIN. This revision serves503/Retry-After and no expense/auth operations; it can start before the new schema. Wait for Cloud Run deployment to finish. The database CHECK additionally rejects old-client open inserts during cutover.
5. Pipeline updates/runs the migration job with FINAL_REVIEWER_EMAIL=reviewer2@example.test and the required command `npm run db:migrate`. The three additive schema migrations precede a guarded transactional open-request backfill. All candidate initial/final/owner roles/identities are validated before any row update; old field timestamps/revisions/history and terminal rows are preserved. The NOT VALID old-client-write CHECK is validated in that transaction. No reset or production seed occurs.
6. Only a successful waited migration execution permits final deployment with MAINTENANCE_MODE=false. Startup refuses unupgraded open records. Retain actual main SHA, CI/deploy run, migration execution, serving revision/image digest/traffic and post-deploy observations. A green local test is not a live migration receipt.
7. Independently retest Requester -> initial reviewer -> final reviewer -> persisted final readback, Return at both stages -> Save -> Resubmit -> first stage, category caps/drafts, rejected access, status filters and category totals. Read a saved request after the expected restart/redeploy. Record tester, expected/actual, time and exact release. Carry relevant Lab6 defects/retests into the final register.

## Dry run and application

For an existing database, enter maintenance and apply additive schema only:

```sh
npx prisma migrate deploy
npm run db:upgrade-reviewers
npm run db:upgrade-reviewers -- --apply
```

The first reviewer command is read-only for rows (it takes a transaction lock for a consistent inventory); it reports candidates and does not validate the constraint or update assignments. The apply command validates all assignments and the guard atomically. Repeating it returns zero updates. Normal pipeline `npm run db:migrate` combines schema migration and apply. A fresh empty database can migrate before local seed. Set both reviewer environment names on the app and FINAL_REVIEWER_EMAIL on the migration job.

## Failure and recovery

- CI/build/image failure occurs before service/database changes.
- A maintenance-deploy failure prevents migration. Inspect the actual serving revision/traffic; do not claim the old service was paused without evidence.
- A schema/backfill failure leaves the maintenance revision serving503. SQL schema migration and the separate reviewer-backfill transaction are distinct; do not claim a failed backfill reverts committed DDL. An invalid reviewer backfill changes zero request rows/events. Inspect the failed job without exposing credentials, correct reviewed configuration/assignment problems, use dry run then apply, and finish the new-image deployment with MAINTENANCE_MODE=false.
- If Prisma records a failed schema migration, inspect its actual transaction/DDL state and use the documented Prisma migration recovery process for that specific failure before retrying. Do not blindly mark a migration applied or edit checksums.
- Keep new schema and data intact. Do not deploy the former single-stage image against PENDING_FINAL_REVIEW data, drop the new columns, reset/seed shared data, clamp amounts or rewrite history. Prefer a reviewed forward correction. Preserve evidence and disclose downtime/blockers.

## Remaining acceptance work

Independent code/contract review; hosted Docker/CI; reviewed staging/main release; live reviewer preflight; actual cloud cutover/migration/deploy/persistence evidence; independent Final UAT. Report/video packaging follows acceptance. Solo authorization and real external peer attribution remain as previously recorded; no second author or review is invented.
