# Pre-release readiness — 11 December 2026 (Asia/Bangkok)

This readiness record now includes the limited live database receipt at 11 December 2026 04:48 Bangkok below. It is not a main release, deployment or independent UAT acceptance. Branch `codex/deps-cross-spawn-pre-release` starts from integrated staging below. The only dependency/application change is three lockfile fields for cross-spawn; no application, schema, migration, seed or deployment workflow changes.

## Repository and instruction check

No tracked `AGENTS.md` exists on staging or main. The existing user checkout was also checked without modification. A local course `agents_md/AGENTS.md` was read as reference for bounded review, independent acceptance and staging-before-main; it is not represented as a versioned repository contract. The original SDN workspace's pending user changes and the existing expense-app checkout/configuration were preserved. Work uses a separate clone.

## Actual PR #53 review and staging integration

- [Independent APPROVED review by thananun-7203](https://github.com/chaproi/club-expense-approval/pull/53#pullrequestreview-6284883814), submitted `2026-12-10T17:30:22Z`, for head `cfafe84d13ee211478c0270f2175bd2692f93ec0`.
- [PR #53](https://github.com/chaproi/club-expense-approval/pull/53) merged into `staging/sprint-3` at `2026-12-10T17:37:09Z` (11 December 00:37:09 Bangkok), commit `75af27fabfe84cc3ed290662ee85e33ca6d2166e`.
- Approval covers staging integration. It does not approve main release, cloud cutover or independent Final UAT. Reviewer explicitly required live reviewer preflight before a main Release PR.
- Reviewer's optional `canDecideExpense` currentStage defense remains a nonblocking observation. Existing runtime/database guards were accepted; no new business logic is added here.
- Public API snapshot: [pr53-review-and-ci.json](pr53-review-and-ci.json). Historical local test identity and publication map remain unchanged in the parent ledger.

## CI-tested content versus merged staging

| Identity | SHA | Tree |
|---|---|---|
| PR #53 CI checkout (actual job log) | `6d7bc28bf409b57c74300b049ce5dd0be880ae4e` | `943b3b5a773472a5394a3c3f023e4e6cb1ad3f1e` |
| Integrated staging | `75af27fabfe84cc3ed290662ee85e33ca6d2166e` | `943b3b5a773472a5394a3c3f023e4e6cb1ad3f1e` |

**Whole trees match.** PR head metadata alone was not used as the tested identity. Actual checkout log plus Git commit API establishes the test merge tree. [Run 48569985649](https://github.com/chaproi/club-expense-approval/actions/runs/48569985649) / [verify job](https://github.com/chaproi/club-expense-approval/actions/runs/48569985649/job/149235052305) succeeded: 197/197 unit/API/SQL tests, 26/26 Chromium tests, build and Docker build. See [ci-equivalence.json](ci-equivalence.json) and [selected original log lines](pr53-ci-selected.log). The full fetched log SHA-256 is retained in the JSON; only selected public lines are committed, not a fabricated full transcript.

No baseline full suite was rerun locally for identical staging content. The dependency change is different content and requires its own PR CI. Its successful run is recorded below separately from PR #53.

## cross-spawn investigation and bounded correction

Reviewer described a pre-existing Windows command/argument-injection dependency concern. Confirmed registry audits found **one vulnerable package / three advisories**, aggregated as critical1, both with all dependencies and `--omit=dev`. This is not a claim of three critical packages or a demonstrated remote exploit in this application.

| Official advisory | Affected 7.x range | First patched 7.x |
|---|---|---|
| [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) | >=7.0.0 <7.1.0 | 7.1.0 |
| [GHSA-m6qr-m48x-3xhh](https://github.com/advisories/GHSA-m6qr-m48x-3xhh) | >=7.0.4 <7.1.0 | 7.1.0 |
| [GHSA-w3gc-668g-rf8f](https://github.com/advisories/GHSA-w3gc-668g-rf8f) | >=7.0.0 <7.1.1 | 7.1.1 |

The findings concern Windows cmd.exe spawning with attacker-controlled arguments/commands. These facts do not demonstrate an exploitable request path in the Linux application image. However, `npm explain cross-spawn` shows a **production** dependency path: root -> argon2@0.44.0 -> cross-env@10.1.0 -> cross-spawn@7.0.6. The runtime Docker image copies node_modules; dismissing this as dev-only would be incorrect.

Selected **7.1.2** from the official registry, not an invented patch version: [7.1.1 security fixes](https://github.com/moxystudio/node-cross-spawn/releases/tag/v7.1.1), [7.1.2 batch-path regression correction](https://github.com/moxystudio/node-cross-spawn/releases/tag/v7.1.2). Version7.1.2 fits parent's existing ^7.0.6, keeps Node>=8 and the same direct dependency ranges. No major upgrade or override. Only version/resolved/integrity for `node_modules/cross-spawn` changed in package-lock.json; package.json and other locked packages are unchanged.

Commands used official `https://registry.npmjs.org` and local ignored cache:

```sh
npm audit --json
npm audit --omit=dev --json
npm explain cross-spawn --json
npm update cross-spawn --package-lock-only --ignore-scripts --no-audit --no-fund
```

Before/after audit reports and explain JSON are retained here (explain's root location normalized to `repository-root`; dependency facts unchanged; retained text uses LF and removes trailing empty lines). Before audits exit1; after audits exit0 with **zero reported vulnerabilities** in both scopes, as of this inspection. This is registry state at execution, not a permanent safety guarantee.

## Dependency-impact verification

[local-checks.json](local-checks.json) identifies actual commands/times and exit codes; Node24.14.0/npm11.9.0 on Windows. Local database URL variables were removed and no database command was run.

| Check | Actual result | Evidence |
|---|---|---|
| Clean install without lifecycle scripts; explicit Prisma client generation | PASS; generation only, no migration | [install](ci-install.log), [generate](prisma-generate.log) |
| TypeScript + Vite build | PASS | [build.log](build.log) |
| Existing pure input/decision/canonical-origin tests | 43/43 PASS, zero skipped | [pure-tests.log](pure-tests.log) |
| Controlled Windows batch argument round-trip | 3/3 PASS: absolute path with spaces, PATH/%~dp0 lookup, quoted command; each seven literal arguments including metacharacters | [script](windows-cross-spawn-smoke.cjs), [log](windows-cross-spawn.log) |
| First Windows harness attempt | FAIL: asserted undefined but successful cross-spawn returns null error; harness corrected to null-or-undefined with status/path/exact-argument assertions retained | [first failure](windows-cross-spawn-first.log), local receipt |

These focused checks complement the dependency PR's hosted Linux install/full PostgreSQL/browser/Docker CI; they do not replace it. CI owns a random disposable PostgreSQL target and its migrations are separate from any live database. Do not run this Windows-only smoke on Linux or label this smoke an exhaustive security test.

## Dependency PR hosted verification

[PR #54 (Ready for review)](https://github.com/chaproi/club-expense-approval/pull/54) targets staging/sprint-3 and remains unmerged with auto-merge disabled. [CI48630779837](https://github.com/chaproi/club-expense-approval/actions/runs/48630779837) succeeded: 197/197 unit/API/SQL tests, 26/26 Chromium tests, build and Docker build; install reported zero vulnerabilities. Actual implementation head `baa392761982b99b01553581c79a90c289191eef` and job checkout `26473016ae94861520ca368ae5cb332f4d6c0ffc` have tree `ac2f49ad156e31cd8bd53d7a6c7d6df7aab3e7e1`. Checkout verified in actual log. See [receipt](dependency-ci.json) and [selected log](dependency-ci-selected.log).

Prior documentation head `ea47ab5678c4cc1c98b315f36ac049a8460641b6` separately passed [CI48631750059](https://github.com/chaproi/club-expense-approval/actions/runs/48631750059),197/197 unit/API/SQL,26/26 Chromium,build,Docker. This live-receipt publication is another documentation-only head; its automatic CI is tracked in PR #54 at the exact new SHA, not inferred from either older run.

This evidence-only follow-up does not relabel that execution as a later SHA. Latest PR-head checks remain visible on PR #54. Independent review and staging integration are still pending; integrated staging remains75af27f and still locks7.0.6.

## Live preflight — PASS at 11 December 2026 04:48 Bangkok

[Published receipt](live-preflight/README.md) for execution `s981b09c9-migrate-pmpkw`: correct database/socket, both distinct REVIEWER accounts,13 legacy SUBMITTED/RETURNED requests,0 invalid assignments, all schema/queries succeeded. REPEATABLE READ / READ ONLY=on, acknowledged rollback with event and no COMMIT. One execution/attempt,0 retries, before/after config fingerprints identical. Task-details API403 remains disclosed; attempts use execution counters and the exact marker. All18 original manifest entries were verified; [provenance](live-preflight/provenance.json) distinguishes byte-identical local receipts from sanitized derivatives and raw provider exports.

This PASS applies only to the snapshot. No Final migration/backfill/deployment was performed. Optional final-column counts do not establish upgrade completion. Final UAT remains NOT RUN; independent review of PR #54 remains pending. No cloud job was rerun to publish these documents.

## Historical live preflight — NOT VERIFIED (before access and execution)

The following records the initial readiness inspection; it is retained rather than rewritten as a successful check. [Original NOT VERIFIED JSON](live-preflight.json) is unchanged.

No verified live connection was available. Existing user checkout's configured PostgreSQL URL is loopback; it was not assumed to be production. No process DATABASE_URL/TEST_DATABASE_URL was configured; psql/gcloud were not on PATH. No credential values were copied or printed, and no database connection/query/migration/upgrade was attempted.

Both reviewer roles and the legacy SUBMITTED/RETURNED assignment counts therefore remain **unknown**, not PASS or zero. See [live-preflight.json](live-preflight.json). Prepared [read-only psql script](../../../sprints/final-preflight-read-only.sql) starts a READ ONLY transaction, guards baseline columns via information_schema, checks exact configured reviewer emails/roles/distinctness and initial/final/requester conflicts. Optional existing final assignment is inspected via to_jsonb, without referencing absent future columns. Script has been statically inspected against baseline/staging source only; no live SQL execution or PostgreSQL syntax validation is claimed.

A future live receipt must also identify the approved environment without credentials, confirm all queries completed, both reviewer checks and zero invalid assignments. Empty open-row results alone cannot establish success. This inspection does not use `upgrade-reviewers` even in dry-run form (it takes a transaction lock).

## Remaining gates and prepared UAT

- Dependency follow-up: hosted CI passed atbaa3927; independent review and authorized merge into staging remain pending. Integrated staging still contains7.0.6 until that merge.
- Live read-only reviewer/legacy assignment preflight: **PASS only at11December2026 04:48 Bangkok**, see the receipt above; reassess if data/config changes. Initial NOT VERIFIED history preserved.
- Independent Final acceptance: [UAT plan](../../../sprints/final-uat.md), every case **NOT RUN**. Preserve Lab6 Medium defect retests and Low observations.
- Main Release PR, merge, deployment, live migration, restart/readback, serving digest/traffic and acceptance/report packaging: **not performed** here.

**Not ready to open a main Release PR yet.** No main PR, auto-merge, deployment, database reset/seed or live migration was requested or executed. Reassess after independent review/dependency integration and recorded acceptance gates; the limited live preflight receipt is now available.
