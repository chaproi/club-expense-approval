# Club Expense Approval

CPE 334 project TH-038. The [Sprint 1 baseline](docs/sprint-1-baseline.md) describes the feature contracts and acceptance tests.

The Final review candidate completes two-stage approval (F-07), permission-scoped status filters (F-08) and final-approved totals by category (F-06). Read the [feature status](docs/features.md), [final design](docs/sprints/final-workflows-design.md), [verification ledger](docs/evidence/final/verification.md) and [upgrade/release procedure](docs/sprints/final-rollout.md). This branch is an implementation candidate; peer acceptance, main release and production acceptance are separate steps.

## Run locally

Install Node.js 24, npm and PostgreSQL. Create a local development database and a separate test database. From the repository root, copy `.env.example` to `.env` and set both connection URLs. Set `SEED_DEMO_PASSWORD` to a local demo password of at least 12 characters. The seed creates two Requesters and two Reviewers with the email addresses in `server/src/seed.ts`. Rerunning it leaves existing demo accounts unchanged.

```powershell
Copy-Item .env.example .env
# Edit the connection URLs and demo password in .env.
npm.cmd ci
npm.cmd run db:migrate
npm.cmd run db:seed
```

For development, run `npm.cmd run dev:api` and `npm.cmd run dev:web` in two terminals, then open http://localhost:5173. Keep `APP_ORIGIN=http://localhost:5173` in `.env` for this setup. Log in with a seeded email such as `requester1@example.test` or `reviewer1@example.test` and the demo password you set. Set `DEFAULT_REVIEWER_EMAIL=reviewer1@example.test` and `FINAL_REVIEWER_EMAIL=reviewer2@example.test`. Both must resolve to distinct REVIEWER accounts; the app stores both assignments on creation and fails503 without them. A requester can submit from My Requests. The assigned reviewer can open the submitted request from Assigned Requests.

To verify the bundled app, run `npm.cmd run build`, set `APP_ORIGIN=http://localhost:3000` in `.env`, then run `npm.cmd start` and open http://localhost:3000. If you change `PORT`, use the matching origin for the bundled app.

## Run the tests

Migrate the separate test database using its connection URL, then run the unit and API suites with `TEST_DATABASE_URL` from `.env`. The API suites create and remove their own uniquely named test accounts and requests.

```powershell
# In a fresh PowerShell terminal, use the same test URL as in .env.
$env:DATABASE_URL = '<your local test database URL>'
npm.cmd run db:migrate
Remove-Item Env:DATABASE_URL
npm.cmd test
```

In Bash, use `npm` in place of `npm.cmd`. To migrate the test database, run `DATABASE_URL='<your local test database URL>' npm run db:migrate` followed by `npm test`.

## Verify the decision workflow

Log in as the assigned reviewer and open a submitted request. The initial Approve saves PENDING_FINAL_REVIEW, not a final approval. Log in as the assigned final reviewer and Approve again to reach APPROVED. Only the current-stage reviewer sees decision controls; both assigned reviewers can read the request. Reject requires a reason of 1–300 characters after trimming. The requester sees the result and rejection reason after loading the details again. A repeat decision returns 409 and reloads the current status.

The API suite covers sequential and concurrent decisions, access restrictions, and reading the result after restarting the app and its Prisma connection. For the automated browser checks, install Chromium once and run Playwright.

```powershell
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

Playwright uses `TEST_DATABASE_URL`, applies the migrations, builds and starts the bundled app on port 4173, and creates isolated accounts and requests that it removes after the suite. Close any existing app on that port before running it. The browser tests cover the Requester → Reviewer → Requester journey for approval/rejection, a stale decision returning 409, and Return → owner correction/save/resubmit → reviewer approval → owner history/DB readback with actual summary counts.

## Verify return, correction and DB counts

As the assigned Reviewer, open SUBMITTED and choose Return for correction with a reason. Its owner can open RETURNED, change title/category/whole-baht amount, Save changes, then Resubmit request. Unsaved edits disable Resubmit. The reviewer can decide the new submission, and the owner can read the complete retained timeline. Each write carries the loaded revision; stale/replayed writes return409 without adding events. Other states remain read-only for the requester.

Use Filter by status in either workspace; All statuses still returns only authorized requests. A selected filter remains selected after decisions and is applied in the API database query.

Reviewer Status summary reads current assigned records from `GET /api/expense-requests/summary`; it does not count history events or unrelated reviewers' data. A request assigned to either review stage is counted once. Approved amounts by category include only final APPROVED requests, plus unchanged historical terminal approvals; PENDING_FINAL_REVIEW contributes no approved amount. Requesters cannot access this endpoint. Detailed API/data/error contracts and AC/STS are under `docs/contracts`.

Reviewed staging integration and a peer-reviewed main release are required before deployment. The main workflow runs CI, builds/pushes the image, deploys a maintenance revision, runs the schema migration plus guarded open-request reviewer upgrade, then enables the new application. A failed migration keeps maintenance active. Read the rollout procedure before release; old images cannot safely interpret the intermediate state. Preserve existing shared data; do not reset or seed the assessed database during an upgrade. Record the actual main SHA, run, revision/digest, traffic and post-deploy retest separately from PR checks.

## Upgrade existing data

The original four migrations remain unchanged. The Final increment adds three migrations and a guarded assignment upgrade. `npm run db:migrate` applies schema changes, validates all open legacy assignments, adds the configured final reviewer, then validates the CHECK preventing old-client single-stage open writes. It never seeds/reset data. Terminal historical rows and all old events retain their existing fields/timestamps. A configuration conflict fails the upgrade transaction instead of guessing a reviewer.

After applying schema changes in a maintenance window, `npm run db:upgrade-reviewers` previews the candidate count without changing rows; `npm run db:upgrade-reviewers -- --apply` applies and validates. On a fresh empty database, migrate first and run the existing local seed afterward. Startup refuses remaining unupgraded open requests. See [recovery instructions](docs/sprints/final-rollout.md).

For an existing local Chromium installation, an optional `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` selects its executable. CI uses the normal Playwright-managed Chromium; no alternate browser dependency is added to the project.
