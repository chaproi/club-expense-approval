# Live reviewer / legacy assignment receipt — PASS at one snapshot

**Snapshot: 11 December 2026, 04:48 Asia/Bangkok.** Execution `s981b09c9-migrate-pmpkw` started `2026-12-10T21:47:55.977992Z` (04:47:55.977992 Bangkok) and completed `2026-12-10T21:48:04.431551Z` (04:48:04.431551 Bangkok). This historical receipt is not a new database query, Final UAT acceptance or migration/deployment receipt. No Cloud job or baseline test suite was rerun to publish it.

## Source integrity and publication boundary

The real local source directory's [original manifest](source-manifest.sha256.json) was checked against **all 18 files** before publication. File contents, not the chat summary, established consistency. [provenance.json](provenance.json) records each original file/hash, published filename/hash and transformation. [sha256.json](sha256.json) hashes the published files. These hashes establish file integrity and correspondence; they are not provider signatures.

- [Marker](preflight-markers.json), [execution evidence](execution-evidence.json), [image index](image-index.json), [original verdict](verdict.json), [executed runner source](runner.cjs) and [SQL blocks](queries.json) are byte-identical copies of the locally retained files. Original JSON files were already selected/processed receipts, **not raw Cloud API/log exports**. The original verdict's PR/gate wording is a historical collection-time snapshot.
- [Before](job-before.sanitized.json) / [after](job-after.sanitized.json) are **sanitized selections**, removing the portal account/email and duplicated service metadata. Retained job spec was already redacted during collection. Full-config fingerprints came from original in-memory configuration; they are not hashes of the sanitized JSON.
- [CLI receipt](cli-execution-receipt.sanitized.json) omits workstation installation paths. [Payload verification](payload-verification.sanitized.json) and [create-attempt receipt](execution-create-attempt.sanitized.json) omit duplicate long encoded args, retaining exact payload/args hashes. They are not represented as original raw artifacts.
- No secret payload, credential, token or connection URL is published. Environment variable names and Secret Manager references are identifiers only. The runner reads its connection URL from runtime environment and never prints it. No Kit config/auth files or unrelated log messages are included.

## Verified findings

| Check | Actual evidence/result |
|---|---|
| Authorized target | Project `cpe-se-course-2026`, region `asia-southeast1`, job `s981b09c9-migrate` |
| Live database / socket | Database `s981b09c9`, schema `public`, Unix socket `/cloudsql/cpe-se-course-2026:asia-southeast1:s981b09c9-pg`; URL target and current_database confirmed |
| reviewer1@example.test | Exists, role REVIEWER |
| reviewer2@example.test | Exists, role REVIEWER, distinct account; executed SQL requires `count(DISTINCT u.id) = 2` |
| Legacy SUBMITTED/RETURNED | **13** open requests; **0** invalid assignments; violations `[]` |
| Scope of assignment checks | Owner REQUESTER, initial/final REVIEWER, initial not requester/planned reviewer2, requester not reviewer2; optional non-null stored final assignment must be distinct, valid and match reviewer2 |
| Schema and queries | Required baseline columns visible; all identity/schema/reviewer/assignment queries succeeded |
| Transaction | REPEATABLE READ, transaction_read_only **on**, statement timeout15s, lock timeout2s |
| Rollback | Explicit ROLLBACK acknowledged and event observed; COMMIT event **not** observed |

Counts are decimal JSON strings converted from PostgreSQL bigint without Number coercion. PASS requires positive account/schema/query/transaction checks, not zero open rows or a successful Cloud execution alone. `open_rows_awaiting_final_assignment=0` does **not** establish backfill completion: the optional Final-schema column may be absent. No Final migration, reviewer backfill, seed/reset or deployment was performed by this preflight/publication work.

## Payload, image and execution identity

- Executed runner SHA-256: `67997120282976c72e6b048225f58470d7c4bd5be67060e31c4126f71164fe18`. It matches the marker and the decoded create payload. Runner is retained as inert evidence under docs; it was not added to application/workflow entrypoints. It imports only node:crypto and the image's @prisma/client6.19.3.
- Exact execution args SHA-256: `bd686af1077607b3096a6d2b65ff9f9ac6909603d5c46b0a7949866f1ac45780`. Command `["sh"]`; execution-only args `["-c", "<Node bootstrap>"]`; original migration args replaced, not appended. tasks1, timeout120s, wait, no env/image update.
- Actual execution Linux/amd64 digest: `sha256:39b2f58b6f6f715446632240edd407a4b54e87865dc2eb961f7840e3a2572544` — same as serving revision `s981b09c9-00009-fwv` at collection. Image tag references baseline `c259afe45eb49311c1f7bb9e166c4443041b9b82`, not Final staging.
- Registry OCI index `sha256:4f5d6c40bafbbf959c27aea5541aef76a6d2a17400c733e209338aaafe9455c2` contains that exact Linux/amd64 child. Index/platform difference was resolved before execution, not mistaken for a different image.
- Source runner syntax, base64 roundtrip, exact argv, real shell decode/hash and installed CLI request parsing were checked before the original execution. Local mock fixtures tested rollback/no commit, exact bigint JSON, zero-row missing-reviewer FAIL and failure redaction; these were not live SQL tests. The recorded Windows long-argument quoting failure and correction remain in payload verification.

## One execution / attempts and limitation

Job executionCount changed **9 -> 10**, latest execution became `s981b09c9-migrate-pmpkw`; taskCount1, succeededCount1, failedCount0, retriedCount0. Exactly one marker matches payload/execution, with CLOUD_RUN_TASK_INDEX0 and CLOUD_RUN_TASK_ATTEMPT0. Thus the available counters and marker support **one attempt, zero retries**; the create journal records a single create with API retries0, and existing job maxRetries0.

**Task-details API returned HTTP403.** Task API details were not available and no permissions were changed. Attempts are established from execution counters plus the runner marker, not from invented task details. `tasks: []` in the derived execution evidence means unavailable detail, not zero tasks. The query verdict remains a separate PASS from the infrastructure success result.

## Job configuration unchanged

Both snapshots retain generation10 and the same UID. Before/after full job spec SHA-256:

`52f62e92b4382bdb9c0b642bf9aba46ec06495317c670bbc953abab7f50b1ff4`

Before/after config SHA-256 (spec plus labels/annotations):

`f7ed37444444714fb3bc4e6e5cdabc40da34b5d25cceeebb5914f049fae71c6a`

Status/lastExecution are intentionally excluded from those fingerprints. The expected execution counters/status changed; the job template, image, original command/args, runtime account and Cloud SQL/secret references did not. No job update, DDL/DML, migration/backfill, upgrade-reviewers, self-approval, merge, Release PR or deploy was performed.

## Remaining release gates

[PR #54](https://github.com/chaproi/club-expense-approval/pull/54) remains Ready for review; independent review and authorized staging integration are pending. [Final UAT](../../../../sprints/final-uat.md) remains **NOT RUN**. Previous [NOT VERIFIED receipt](../live-preflight.json) is preserved as history, superseded only for this live snapshot. Any later data/config drift requires reassessment; this is not a permanent preflight guarantee. Publication CI is tracked on its own exact PR head, separately from older successful runs.
