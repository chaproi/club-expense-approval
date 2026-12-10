# Final independent UAT plan — not an execution receipt

Prepared 11 December 2026. All cases below are **NOT RUN** for the Final acceptance version. PR #53 approval and automated CI do not substitute for independent UAT. Keep prior Lab 6 reports and [defect correction register](../labs/lab-06/defect-correction.md) unchanged as historical evidence.

## Version and execution fields

- Integrated staging: `75af27fabfe84cc3ed290662ee85e33ca6d2166e` (PR #53); dependency [PR #54](https://github.com/chaproi/club-expense-approval/pull/54) has passing CI atbaa3927 but must be independently reviewed/integrated before selecting the release candidate.
- Final accepted release SHA / image digest / serving revision / environment: **TBD, not deployed by this readiness work**.
- Independent tester / execution date with timezone / acceptance decision: **TBD**.
- For each case retain exact version, expected/actual result, synthetic record IDs, evidence and defect/retest links. Do not include passwords, sessions or database URLs.
- Execute mutation scenarios only in the separately approved UAT environment. This plan authorizes no production migration, reset, seed, restart or deployment.

## Planned cases

| ID / trace | Scenario and expected observation | Status |
|---|---|---|
| FINAL-UAT-01 / F07-01/02/08, F06-05/06 | Requester submits; initial reviewer approves to PENDING_FINAL_REVIEW; approved baht totals remain unchanged. Final reviewer approves to APPROVED; amount counted once in correct category. Three actors read consistent ordered history. | NOT RUN |
| FINAL-UAT-02 / F07-04/05, F04/F05 | Return with reason from each stage; owner edits, explicitly saves then resubmits to stage 1. Retain prior round/stage/actor/reason; old decision is 409 and changes nothing. | NOT RUN |
| FINAL-UAT-03 / F07-03, NFR01 | Anonymous401, requester403, unrelated reviewer404, assigned future reviewer read-only / decision409; ownership and exact-Origin denials leave fields/history unchanged. Do not expose credentials in captures. | NOT RUN |
| FINAL-UAT-04 / F07-06 | Two same-revision decisions race in an approved test environment: exactly one success and one409; exactly one event and no duplicate final approval. | NOT RUN |
| FINAL-UAT-05 / F08-01/02/03/05 | All plus SUBMITTED, RETURNED, PENDING_FINAL_REVIEW, APPROVED, REJECTED filters return only authorized matching rows, deterministic order, no duplicates; empty/unknown/repeated/forged query400. Both assigned reviewers see correct scope. | NOT RUN |
| FINAL-UAT-06 / F08-04 | Both roles: selection retained after mutation; no stale rows during loading/error; empty state and retry behave correctly. | NOT RUN |
| FINAL-UAT-07 / F06-01..06 | Reviewer-only summary: five-state counts, zero states, assigned scope and approved category sums exact once; requester403, anonymous401, unrelated reviewer zero scope. Return/resubmit never inflates totals. | NOT RUN |
| FINAL-UAT-08 / category limits, F05/BF-01 | Whole-baht boundaries: ACTIVITY1..150000, EQUIPMENT1..120000, TRAVEL1..100000; reject zero/fraction/over-cap. Draft explicit save/recovery and real409 stale-edit recovery preserve user edits and server revisions (including BF-01). | NOT RUN |
| FINAL-UAT-09 / NFR02, F07-07 | Save snapshot, then independently authorized restart/redeploy of UAT version; exact persisted fields/revisions/history and summary read back. Preserve legacy terminal snapshots. Record actual restart/revision receipt; refresh alone is insufficient. | NOT RUN |
| FINAL-UAT-10 / rollout | Separately authorized cutover rehearsal: maintenance503/Retry-After, invalid assignment leaves request rows unchanged, guarded upgrade/idempotence, forward recovery. Do not run on live under this plan. | NOT RUN |
| FINAL-UAT-11 / DEF-TH038-01 #30 | Independently retest original malformed login payloads: safe400 INVALID_INPUT, no session/data mutation. Keep original report and link actual retest. | NOT RUN |
| FINAL-UAT-12 / DEF-TH038-02 #31 | Independently retest alias GET/HEAD redirect to configured canonical origin then successful valid login; wrong-Origin API writes stay denied. | NOT RUN |
| FINAL-UAT-13 / OBS-TH038-01/02 | Observe cross-tab logout handling and UTF-16 emoji title counting. Existing Low observations remain open; obtain explicit tester disposition rather than claim fixed. | NOT RUN |

## Acceptance gates still pending

Independent tester must record expected/actual results and disposition of failures/Low observations for the exact Final version. Complete live reviewer read-only preflight before any main Release PR. Dependency correction needs its own review and staging integration. Main release approval, cloud cutover/migration, serving revision/digest/traffic and post-deploy persistence remain separate future evidence; none is claimed here.
