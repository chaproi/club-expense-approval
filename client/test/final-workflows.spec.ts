import { test, expect, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { hash } from "argon2";

const runId = process.env.E2E_RUN_ID!;
const db = new PrismaClient({ datasourceUrl: process.env.TEST_DATABASE_URL });
const password = runId;
const owner = `final-owner-${runId}@example.test`,
  initial = `reviewer-${runId}@example.test`,
  final = `final-${runId}@example.test`;
test.beforeAll(async () => {
  const passwordHash = await hash(password);
  await db.user.createMany({
    data: [
      {
        email: owner,
        displayName: "Final E2E Owner",
        role: "REQUESTER",
        passwordHash,
      },
      {
        email: initial,
        displayName: "Final E2E Initial",
        role: "REVIEWER",
        passwordHash,
      },
      {
        email: final,
        displayName: "Final E2E Final",
        role: "REVIEWER",
        passwordHash,
      },
    ],
  });
});
test.afterAll(async () => {
  try {
    await db.expenseRequest.deleteMany({
      where: { requester: { email: owner } },
    });
    await db.user.deleteMany({
      where: { email: { in: [owner, initial, final] } },
    });
  } finally {
    await db.$disconnect();
  }
});
async function login(page: Page, email: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Log out", exact: true }),
  ).toBeVisible();
}
async function switchUser(page: Page, email: string) {
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await login(page, email);
}
const filter = (page: Page) =>
  page.getByLabel("Filter by status", { exact: true });

test("T-F07-04/05/08 T-F08-04/05 T-F06-05/06: stage2 return resets both approvals; filtered final decision updates persisted category totals", async ({
  page,
}) => {
  test.setTimeout(60000);
  const title = `Two stage ${runId}`,
    corrected = `Two stage corrected ${runId}`;
  await page.goto("/");
  await login(page, owner);
  await page.getByLabel("Title", { exact: true }).fill(title);
  await page.getByLabel("Category").selectOption("ACTIVITY");
  await page.getByLabel("Amount (baht)", { exact: true }).fill("125000");
  await page
    .getByRole("button", { name: "Submit request", exact: true })
    .click();
  await expect(page.getByText("Request submitted.")).toBeVisible();
  await switchUser(page, final);
  await page.getByRole("button", { name: title, exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Approve", exact: true }),
  ).toHaveCount(0);
  await switchUser(page, initial);
  await page.getByRole("button", { name: title, exact: true }).click();
  await page.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(
    page.getByText("Initial review approved. Waiting for final review."),
  ).toBeVisible();
  await expect(page.getByTestId("approved-ACTIVITY")).toHaveText("0 baht");
  await switchUser(page, final);
  await filter(page).selectOption("PENDING_FINAL_REVIEW");
  await page.getByRole("button", { name: title, exact: true }).click();
  await page
    .getByLabel("Return reason", { exact: true })
    .fill("Change to equipment and revise amount");
  await page
    .getByRole("button", { name: "Return for correction", exact: true })
    .click();
  await expect(filter(page)).toHaveValue("PENDING_FINAL_REVIEW");
  await expect(page.getByText("No requests match this status.")).toBeVisible();
  await switchUser(page, owner);
  await page.getByRole("button", { name: title, exact: true }).click();
  await page.getByLabel("Corrected title", { exact: true }).fill(corrected);
  await page
    .getByLabel("Corrected category", { exact: true })
    .selectOption("EQUIPMENT");
  await page
    .getByLabel("Corrected amount (baht)", { exact: true })
    .fill("110000");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByText("Changes saved.")).toBeVisible();
  await page
    .getByRole("button", { name: "Resubmit request", exact: true })
    .click();
  await expect(page.getByText(/Stage 1 of 2/)).toBeVisible();
  await switchUser(page, final);
  await page.getByRole("button", { name: corrected, exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Approve", exact: true }),
  ).toHaveCount(0);
  await switchUser(page, initial);
  await filter(page).selectOption("SUBMITTED");
  await page.getByRole("button", { name: corrected, exact: true }).click();
  await page.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(
    page.getByText("Initial review approved. Waiting for final review."),
  ).toBeVisible();
  await expect(filter(page)).toHaveValue("SUBMITTED");
  await switchUser(page, final);
  await filter(page).selectOption("PENDING_FINAL_REVIEW");
  await page.getByRole("button", { name: corrected, exact: true }).click();
  await page.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(page.getByTestId("approved-EQUIPMENT")).toHaveText(
    "110,000 baht",
  );
  await expect(page.getByTestId("summary-APPROVED")).toHaveText("1");
  await expect(page.getByText("No requests match this status.")).toBeVisible();
  await filter(page).selectOption("APPROVED");
  await page.getByRole("button", { name: corrected, exact: true }).click();
  await page.screenshot({
    path: "docs/evidence/final/two-stage-approved.png",
    fullPage: true,
  });
  await switchUser(page, owner);
  await page.reload();
  await page.getByRole("button", { name: corrected, exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Request details" }).getByRole("button"),
  ).toHaveCount(0);
  await expect(
    page.getByText("Change to equipment and revise amount", { exact: true }),
  ).toBeVisible();
  const row = await db.expenseRequest.findFirstOrThrow({
    where: { title: corrected, requester: { email: owner } },
    include: { events: { orderBy: { revision: "asc" } } },
  });
  expect(row).toMatchObject({
    status: "APPROVED",
    currentStage: 2,
    amountBaht: 110000,
    revision: 6,
  });
  expect(row.events.map((e) => [e.type, e.stage, e.revision])).toEqual([
    ["SUBMITTED", 1, 0],
    ["PENDING_FINAL_REVIEW", 1, 1],
    ["RETURNED", 2, 2],
    ["EDITED", 2, 3],
    ["RESUBMITTED", 1, 4],
    ["PENDING_FINAL_REVIEW", 1, 5],
    ["APPROVED", 2, 6],
  ]);
});

test("T-F08-04: both roles get safe filter loading/empty/error and can retry without showing stale rows", async ({
  page,
}) => {
  for (const email of [owner, initial]) {
    await page.goto("/");
    await login(page, email);
    await page.route("**/api/expense-requests?status=REJECTED", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: '{"error":{"code":"INTERNAL_ERROR"}}',
      }),
    );
    await filter(page).selectOption("REJECTED");
    await expect(page.getByRole("alert")).toContainText(
      "Could not load expense requests.",
    );
    await expect(page.locator(".request-card")).toHaveCount(0);
    await page.unroute("**/api/expense-requests?status=REJECTED");
    await page
      .getByRole("button", { name: "Retry loading requests", exact: true })
      .click();
    await expect(
      page.getByText("No requests match this status."),
    ).toBeVisible();
    await expect(filter(page)).toHaveValue("REJECTED");
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    await page.route(
      "**/api/expense-requests?status=RETURNED",
      async (route) => {
        await gate;
        await route.continue();
      },
    );
    await filter(page).selectOption("RETURNED");
    await expect(
      page.getByText("Loading expense requests…", { exact: true }),
    ).toBeVisible();
    release();
    await expect(
      page.getByText("No requests match this status."),
    ).toBeVisible();
    await page.unroute("**/api/expense-requests?status=RETURNED");
    await filter(page).selectOption("");
    await expect(filter(page)).toHaveValue("");
    await page.getByRole("button", { name: "Log out", exact: true }).click();
  }
});
