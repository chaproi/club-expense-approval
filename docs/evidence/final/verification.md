# Final workflows verification ledger

10 December 2026. Refs #38/#37. Main/last deployed baseline c259afe45eb49311c1f7bb9e166c4443041b9b82. Final tested production and test source: **2efbda81d15a403e517f89b32f337b91e407c84b**. Later documentation and CI artifact-path updates do not relabel these runs as execution at a newer SHA.

## Current pre-release status — 11 December 2026

PR #53 is independently approved and merged into staging. [Readiness evidence](pre-release-2026-12-11/README.md) records actual review, merge/CI SHA and identical trees, dependency audits/remediation, and the live preflight PASS limited to11December2026 04:48 Bangkok. Historical NOT VERIFIED evidence is preserved. The original local execution identities and failures below remain historical evidence; they are not relabelled as newer executions. No main release/deploy or independent Final UAT is claimed.

## Publication identity

The authorized GitHub connector published the ordered history after command-line Git lacked credentials. Metadata changes the public commit IDs; every blob and entire tree was checked for exact equality. Local tested source2efbda8 is identical in whole-tree content to published source129ef97e47f6b149761274d67d50d6bf4dfcb98f. [publication-map.json](publication-map.json) maps all8 original commits to their public equivalents and retains raw original Git commit objects whose hashes were independently rechecked. Later documentation/CI artifact updates remain distinct from that test source.

## Executed local verification

| Check | Actual result | Evidence |
|---|---|---|
| Focused tests-first RED on 89d58cd (original production c259afe) | 10 executed, 0 passed, 10 semantic failures, 0 skipped. Missing assignment rejection, initial-only finalization, filters and totals failed before production edits. | [red.log](red.log); preserved in commit1773127 |
| Final TypeScript/server/client production build | PASS, exit0, Vite29 modules | [build-final.log](build-final.log) |
| Final full unit/API/SQL/upgrade suite | **197 executed, 197 passed, 0 failed/cancelled/skipped**, 4989.811012ms | [api-final.log](api-final.log) |
| Final complete Chromium browser suite | **26 executed, 26 passed, 0 failed/skipped**, one worker, no retries, runner1.3m | [browser-final.log](browser-final.log) |
| Populated legacy upgrade | Within actual T-F07-07: first four historical migrations create the old schema;4 requests/8 events seeded;3 new migrations; invalid assignments/dry-run leave rows unchanged; apply changes only2 open final assignments; repeated apply0; original fields/timestamps/revisions/events and all4 checksums exact; final guard validated; fresh-client readback exact | server/test/final-upgrade.test.ts; final API log |
| New cutover safety | Old-client open INSERT, initial-stage finalization and duplicate reviewers rejected by SQL; duplicate event revision rejected; maintenance reads/writes503 with Retry-After and unchanged data | server/test/final-workflows.test.ts; final API log |
| Configuration/whitespace | Both workflows and Compose parsed as YAML; git diff --check PASS. Original4 migration blob hashes and package-lock unchanged. | commit tree and local review |

Execution environment: Node24.22.3, real isolated PostgreSQL17.7, owned random test_lab7 database/matching role/public schema/loopback guard. The PostgreSQL runtime was installed outside the repository; no app database dependency was added. Browser binary from @sparticuz/chromium158.0.1 (Chromium158.0.8127.0), selected using optional PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH; no web-security-disabling flags were added and no repository browser dependency changed. Normal CI continues to install the pinned Playwright Chromium. This local alternate browser does not prove hosted Chromium/Docker success.

Commands against the isolated target:

```sh
npm run db:migrate
npm run build
npm test
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/tmp/chromium npm run test:e2e
```

Migration receipt in [migration.log](migration.log) is the local existing-test-target final guard application plus zero-candidate upgrade. Fresh and populated seven-migration behavior is separately verified by final-upgrade.test.ts and browser startup. Neither is a live CloudSQL migration execution.

## Selected final test assertions

Actual test files are preserved, with setup and complete assertions. Domain example: server/test/final-workflows.test.ts T-F07-02 creates through the API, initial approval returns PENDING_FINAL_REVIEW, final approval yields APPROVED/currentStage2/revision2, and history is exactly SUBMITTED(1,0),PENDING_FINAL_REVIEW(1,1),APPROVED(2,2). T-F07-06 races two decisions at each stage and expects exactly [200,409] and one appended event.

Access example: T-F07-03 expects anonymous401, requester403, unrelated reviewer404 and assigned future-stage reviewer409, comparing owner detail before/after every denial. T-F08-03 verifies another owner/unassigned reviewer gets no rows for All or intermediate-state filters and detail404. T-F06-05/06 verifies Requester403 and anonymous401 for the summary, with exact authorized aggregates and zeros for an unrelated reviewer.

The final browser workflow exercises three real logins, future-reviewer read-only controls, first approval with zero approved amount, final-stage Return, owner correction/manual Save/Resubmit, stage1 restart, both approvals, retained filter after list removal, approved Equipment110000 exactly once, requester reload, exact seven history events/revisions and retained return reason. A separate test verifies actual loading/error/empty/retry behavior for both roles. The inherited category boundaries, real409 draft recovery and BF-01 remain enabled. The new state is also covered by the inherited read-only draft case.

Selected screenshots: [final approval/totals/filter](two-stage-approved.png), [return and summary](return-summary.png), [resubmitted final history](resubmitted-final-history.png). Screenshots use synthetic test records; DB assertions establish persistence and API checks establish permissions.

## Preserved intermediate failures and corrections

- [regression-first.log](regression-first.log):193/194 passed, one expected-revision assertion still used4 after the extra final-stage event. The expectation became5 and exact two-stage history was added; no test/assertion disabled. [regression-green.log](regression-green.log):195/195 before final SQL/maintenance cases.
- [browser-first.log](browser-first.log):24 browser-launch failures, because the system Chromium launcher pointed to an absent binary. These were environment failures with no executed browser journeys. The normal download route was unavailable; a real external binary supplied the later local executions.
- [browser-second.log](browser-second.log):25/26 passed; the new test's exact Category label locator did not match the existing nested label. Corrected the locator, retained all behavioral assertions, and reran the complete26 cases at2efbda8.
- One typecheck attempt reported TS7022 in the maintenance test's fetch-response inference. An explicit Response annotation fixed it in2efbda8; the final build then passed.
- [focused-green.log](focused-green.log) and [build.log](build.log) are intermediate working-tree checks before the completed cutover guard. They are not attributed to final source. Failed RED remains historical, not removed or relabelled.

## Acceptance and publication status

| Item | Status |
|---|---|
| F-06/F-07/F-08 implementation and local verification | Complete at tested source; no in-scope feature left Planned in this candidate |
| Independent contract/code review | PR #53 APPROVED by thananun-7203 at cfafe84: [real review](https://github.com/chaproi/club-expense-approval/pull/53#pullrequestreview-6284883814). Approval for staging only; dependency follow-up needs separate review. |
| Sprint3 staging integration | PR #53 merged 10December17:37:09UTC (11December Bangkok), staging75af27f. Whole tree943b3b5 equals actual hosted test merge6d7bc28. |
| Publish Final feature branch/PR | User explicitly authorized review, necessary fixes, publication to chaproi/club-expense-approval and PR creation into staging/sprint-3 on10December2026. The earlier automatic push rejection is historical; no alternate route was used. Ordered public commits and verified identities are recorded in publication-map.json. [PR #53](https://github.com/chaproi/club-expense-approval/pull/53) merged into staging; original publication map preserved. |
| Hosted CI and Docker build | PR #53 [run48569985649](https://github.com/chaproi/club-expense-approval/actions/runs/48569985649) SUCCESS at actual merge6d7bc28:197/197,26/26,build,Docker. Tree equal to integrated staging; no unnecessary baseline rerun. Dependency follow-up CI is separate. |
| Dependency readiness | Confirmed cross-spawn7.0.6 advisories; bounded lockfile update7.1.2, both local audits zero, build43 pure tests and3 Windows cases pass. [PR #54 CI48630779837](https://github.com/chaproi/club-expense-approval/actions/runs/48630779837) passed197/197,26/26,build,Docker atbaa3927 (actual checkout2647301, same tree). Later evidence-only edits are distinct. Independent review/staging integration still required; see readiness evidence. |
| Live reviewer/legacy assignment preflight | **PASS at11December2026 04:48 Bangkok only**: execution s981b09c9-migrate-pmpkw, correct database/socket, two distinct REVIEWER accounts,13 open/0 invalid, schema/queries succeeded, REPEATABLE READ/READ ONLY, rollback acknowledged/event observed, no COMMIT. One attempt/0 retries; config hashes unchanged. Task-details API403 disclosed. [Receipt/provenance](pre-release-2026-12-11/live-preflight/README.md). Initial [NOT VERIFIED record](pre-release-2026-12-11/live-preflight.json) retained; no Final migration/backfill/deploy or UAT PASS implied. |
| Final main release/cloud deployment/live migration/readback | Not executed; baseline production not replaced |
| Independent Final UAT/retests | Pending; developer automated checks do not replace independent acceptance |
| PDF/video | Follow final accepted release; earlier sprint/lab evidence remains distinct |

The [rollout](../../sprints/final-rollout.md) explains maintenance, fail-closed backfill and forward recovery. PR #53 review and hosted CI are complete for integrated staging. This ledger does not claim main release readiness before dependency follow-up and independent UAT gates are satisfied; live preflight is satisfied only for its recorded snapshot. See the [pending Final UAT plan](../../sprints/final-uat.md). Existing Low Unicode counting/cross-tab UI limitations remain in historical SRS; no missing required Final feature is renamed technical debt. AI assistance: implementation, test design/execution and documentation by Codex; no independent reviewer identity/approval or UAT result is invented.
