# Maintenance startup correction — failed release62492d4

Candidate branch `codex/fix-maintenance-startup` starts from freshly fetched main `62492d4f470bcd06354c05b8c3792a0a4cf7f41b`; there were zero later main commits at branch creation. No tracked repository/ancestor AGENTS.md exists. Local course guidance was read as reference; the user's explicit main-targeted fix PR instruction controls this bounded correction. Existing user working copies/pending work were preserved.

## Confirmed defect and scoped correction

[Original run48736549415](https://github.com/chaproi/club-expense-approval/actions/runs/48736549415) failed at the maintenance revision on11December2026 14:32 Bangkok. Original receipt manifest verified7/7; selected byte-identical local derived receipts are retained as original-* with original-source-manifest.json and verification.json source/published hashes. The original local receipt is unchanged, and no raw provider export or current success is invented.

Before this change, the real server entrypoint unconditionally constructed Prisma and awaited $connect before checking MAINTENANCE_MODE. Therefore the maintenance response middleware could not start when DB initialization failed. The failed revision log contains PrismaClientInitializationError/P1001 before startup probe failure; source inspection and the meaningful RED regression reproduce the startup coupling.

The correction reads maintenance mode first. Maintenance creates no PrismaClient, performs no DB connection or Final-schema assertion, and can serve HTTP without DATABASE_URL. The existing early middleware still rejects every request, including auth/expense reads/writes, with503 / code MAINTENANCE / Retry-After60 / Cache-Control:no-store, before sessions/routers/database code. AppOptions requires a DB except for explicit maintenance mode; no dummy database is passed.

Normal mode still requires DATABASE_URL, awaits $connect and assertNoLegacyOpenRequests before app.listen, and propagates startup errors. No schema guard is removed or swallowed. Shutdown closes HTTP once for either signal; disconnects only the normal-mode Prisma instance. Shutdown errors set a failing exit code with a generic message. No port, Cloud timeout, Dockerfile, workflow, dependency, migration, seed, traffic or Cloud configuration change.

## Actual local RED → GREEN and verification

| Check | Actual result | Evidence |
|---|---|---|
| Original main production plus new real-entrypoint regression |3 tests:1 normal failure-closed PASS,2 maintenance startup FAIL;0 skipped | [RED](startup-red.log) |
| Same regression assertions after correction |3/3 PASS,0 failed/skipped | [GREEN](startup-green.log) |
| Existing canonical-origin/input/decision tests |43/43 PASS,0 failed/skipped | [related](related-tests.log) |
| TypeScript/server/Vite production build |PASS (29 client modules) | [build](build.log) |

Commands/times/exit codes: [local-checks.json](local-checks.json). Exact tested bytes and source-receipt mapping: [verification.json](verification.json). No local PostgreSQL schema/migration/seed/reset was run. Live/test DB environment variables were removed from verification commands.

The startup regression spawns `node --import tsx server/src/index.ts`, the actual entrypoint, with no env-file. It supplies a synthetic local TCP endpoint that rejects all PostgreSQL connections, or no URL at all. Maintenance returns the specified body/headers on auth/expense endpoints with **zero TCP connection attempts**. Normal mode really attempts that peer, exits nonzero on initialization failure, and never exposes HTTP. Synthetic credentials are test-only literals, not a real database URL or secret.

Windows cannot deliver a catchable POSIX SIGTERM to the child (TerminateProcess semantics), so local checks establish termination and no DB use; hosted Linux CI additionally asserts graceful exit0 on SIGTERM. Healthy normal-mode DB/schema behavior remains covered by the inherited hosted PostgreSQL/E2E suite and unchanged guard. Hosted PR CI must be reported separately at its exact head; local results do not claim it already passed.

## Read-only P1001 investigation — facts versus hypotheses

[Sanitized Cloud diagnostics](cloud-diagnostics.sanitized.json), observed11December2026 **15:50 Bangkok**:

- Cloud SQL `s981b09c9-pg`: **STOPPED**, activationPolicy **NEVER**, POSTGRES_16, correct connection reference/region. This is a confirmed current availability blocker consistent with P1001. It does not prove exactly when/why/by whom the instance was stopped or that this was its state at14:32.
- Incident query window14:30–14:34 Bangkok returned0 Cloud SQL log entries and0 operations. Team logging-view definition access was denied. Absence in these queries is **not** proof that no event occurred or that full historical visibility exists. Recent operations show UPDATE at06:00–06:01 Bangkok; operation timing/type alone does not establish its changed settings or actor. [Recent operation metadata](cloud-sql-recent-operations.sanitized.json).
- Old revision00009, failed revision00010 and migration job have the same runner service account, Cloud SQL attachment, no configured VPC connector/egress/network-interface annotations, no extra volumes and identical secret *references*. Both revision TCP startup probes use8080 with the same settings. Values/versions behind `latest`, effective network reachability and DB credentials were **not** inspected/verified; no secret payload or actual connection URL was read.
- Scoped failed-revision logs reconfirm P1001/initialization/startup-probe classifiers. Underlying incident-time network/activation/credential/socket explanation remains **NOT VERIFIED**. This code fix removes the maintenance startup dependency; it does **not** recover Cloud SQL or demonstrate normal-mode connectivity.
- Public GET /, /api/auth/me and /api/expense-requests returned503, text/html, body `Service Unavailable`, no Retry-After or Cache-Control. These are platform-style failures, **not** the application's JSON MAINTENANCE contract. Failed latest revision remains unready despite desired maintenance=true; old revision is listed at100% traffic, which does not prove HTTP availability.

Only metadata/log reads and unauthenticated GETs were used. No Cloud mutation, job execution, secret access, migration/backfill/reset/seed, instance activation, workflow dispatch/rerun, restart/redeploy or traffic change. Original migration step was skipped; no release backfill success is claimed.

## Pending review and recovery gates

Independent review and hosted CI are required on this fix PR into main. Do not merge/redeploy or rerun migration as part of this task. Cloud SQL availability must be investigated/recovered under separate authorization before a normal release can succeed; startup regression passing is not production recovery. Later authorized cutover must verify Cloud Run readiness and the actual app503 JSON/headers in maintenance, successful guarded migration/backfill, then normal startup/readiness and serving digest/traffic.

**Final UAT remains NOT RUN. Persistence after restart/redeploy remains NOT VERIFIED.** Prior failure logs/receipts are preserved. No new acceptance, migration or deployment evidence is fabricated.
