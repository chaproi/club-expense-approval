# Final workflow release and recovery

10 December 2026. Implementation candidate; this document is not a production execution receipt. Refs #38/#37. Review actual source, CI and this procedure before the main release.

## Current readiness — 11 December 2026

[PR #53](https://github.com/chaproi/club-expense-approval/pull/53) received independent APPROVED review from thananun-7203 at cfafe84 and merged into staging/sprint-3 at `75af27fabfe84cc3ed290662ee85e33ca6d2166e`. Hosted [CI48569985649](https://github.com/chaproi/club-expense-approval/actions/runs/48569985649) passed197/197 tests,26/26 browser tests,build andDocker at merge6d7bc28; its entire tree matches integrated staging. Original local evidence is retained separately. [Readiness details](../evidence/final/pre-release-2026-12-11/README.md).

[PR #54 (Ready for review)](https://github.com/chaproi/club-expense-approval/pull/54) updates only cross-spawn7.0.6 to7.1.2; [CI48630779837](https://github.com/chaproi/club-expense-approval/actions/runs/48630779837) passed197/197,26/26,build,Docker atbaa3927 (checkout2647301 with same tree). Evidence-only edits remain separately identified; independent review/staging integration is a separate gate. Historical initial status was **NOT VERIFIED**, with [read-only SQL](final-preflight-read-only.sql) prepared but not executed; the [original receipt](../evidence/final/pre-release-2026-12-11/live-preflight.json) remains unchanged. Subsequently, execution `s981b09c9-migrate-pmpkw` established **PASS only at11December2026 04:48 Bangkok**: both distinct REVIEWER accounts,13 open/0 invalid assignments, correct database/socket, successful schema/queries, REPEATABLE READ/READ ONLY and rollback/no COMMIT. [Live receipt](../evidence/final/pre-release-2026-12-11/live-preflight/README.md) retains hashes and Task-details API403 limitation. No Final migration/backfill/deployment occurred. [Final UAT](final-uat.md) is prepared with all cases NOT RUN. Main remained c259afe at the recorded inspection; the live preflight collection confirmed serving revision s981b09c9-00009-fwv using the baseline image, not Final staging. This publication does not repeat Cloud inspection or claim current serving state beyond that snapshot. No main Release PR, deploy, live migration, upgrade-reviewers, reset or seed was performed. The operational procedure below is future work requiring separate authorization, not a receipt or instruction to execute during this readiness check.

## Failed release and startup correction — 11 December 2026

Release `62492d4f470bcd06354c05b8c3792a0a4cf7f41b` / [run48736549415](https://github.com/chaproi/club-expense-approval/actions/runs/48736549415) failed at the maintenance revision; migration/backfill and final deployment were skipped. Failed revision00010 logged Prisma initialization/P1001 before its TCP startup probe failed. [Preserved receipt, regression and read-only diagnostics](../evidence/final/maintenance-startup-fix-2026-12-11/README.md) distinguish this failed attempt from earlier pre-release snapshots.

The bounded correction makes maintenance HTTP startup independent of Prisma connection and Final schema. Auth/expense requests must return503 MAINTENANCE JSON with Retry-After and Cache-Control:no-store without DB access. Normal startup still connects and passes assertNoLegacyOpenRequests before listening, and shutdown closes only resources owned by that mode. No port/probe-timeout change is justified by the current evidence.

Read-only inspection at15:50 Bangkok found Cloud SQL STOPPED/activationPolicy NEVER. This code correction is **not** database recovery. Do not rerun cutover/migration without separately authorized DB availability investigation/recovery. At a later authorized attempt, verify actual maintenance revision readiness plus HTTP body/headers rather than infer maintenance from env=true or old traffic metadata. Final UAT remains NOT RUN; restart/redeploy persistence remains NOT VERIFIED. No merge, deploy, Cloud resource update or job execution is performed by this fix preparation.

## Review and deployment order

1. Refresh staging/sprint-3 by fast-forward from accepted main only after verifying it has no unique commits. Review the bounded Final feature PR into staging, including the contract/design commit, preserved RED, implementation and actual GREEN results. PR #53 staging review is complete as recorded above; dependency follow-up and any main release require their own reviews.
2. PR #53 staging build/regression/browser/Docker CI has passed with identical merged content; reuse that baseline evidence. Run new CI for dependency changes and inspect its exact tested version. Only after remaining gates, use a separately reviewed release PR into main. Preserve the immutable release commit/tag; do not rewrite prior sprint/lab evidence or silently replace the assessed version.
3. Confirm that the live database has both configured seeded REVIEWER accounts, reviewer1@example.test and reviewer2@example.test. Every open request's initial reviewer must differ from reviewer2 and its requester. [Snapshot preflight](../evidence/final/pre-release-2026-12-11/live-preflight/README.md) passed at11December2026 04:48 Bangkok; this is a dated read-only check, not permission to skip assignment validation at cutover. Reassess if data/config changes. If not valid, resolve a reviewed assignment policy before release; the upgrade deliberately fails instead of choosing another reviewer.
4. Existing main pipeline runs reusable CI, builds/pushes the image, then deploys that new image in MAINTENANCE_MODE=true using the existing DATABASE_URL and correct APP_ORIGIN. This revision must start HTTP without connecting to the database or querying Final schema, and serve503 MAINTENANCE JSON/Retry-After/Cache-Control:no-store before any expense/auth operation. Normal mode must still connect and validate legacy upgrades before listening. Wait for Cloud Run deployment to finish. The database CHECK additionally rejects old-client open inserts during cutover.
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

## Rollout acceptance checklist — evidence publication

- [x] Retain PR #53 independent staging review/merge and exact-tree hosted CI evidence.
- [x] Publish manifest-verified live reviewer/legacy assignment PASS for11December2026 04:48 Bangkok only; preserve earlier NOT VERIFIED and Task-details API403.
- [ ] Obtain independent review of PR #54 and authorized integration into staging.
- Automatic CI for the exact receipt-publication head: inspect PR #54 checks and its description for the final result. Older CI receipts remain tied to their original SHAs; no baseline suite is rerun manually for this publication.
- [ ] Independent Final UAT — all cases remain NOT RUN.
- [ ] Separately authorize/review main Release PR; no release PR/merge was performed here.
- [ ] Execute authorized Final cutover/migrations/backfill/deploy and record actual live persistence evidence — NOT EXECUTED by this work.

## Remaining acceptance work

PR #53 independent review, hosted Docker/CI and staging integration are complete. Remaining: dependency follow-up independent review/staging integration (CI passed atbaa3927); live reviewer preflight (PASS only at11December2026 04:48 Bangkok, retain receipt/reassess drift); independent Final UAT (NOT RUN); separately authorized main release and actual cloud cutover/migration/deploy/persistence evidence. Report/video packaging follows acceptance. Solo authorization and real external peer attribution remain as previously recorded; no second author or review is invented.
