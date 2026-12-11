import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, after, test } from "node:test";
import type { Server } from "node:http";
import { PrismaClient } from "@prisma/client";
import { hash } from "argon2";
import { createApp } from "../src/app.js";

const url = process.env.TEST_DATABASE_URL;
if (!url)
  throw new Error(
    "Set TEST_DATABASE_URL to an isolated migrated PostgreSQL database.",
  );
let db = new PrismaClient({ datasourceUrl: url });
const marker = randomUUID(),
  password = randomUUID(),
  origin = "http://localhost:5173";
const actors = {
  owner: {
    email: `final-owner-${marker}@example.test`,
    displayName: "Final Owner",
    role: "REQUESTER",
  },
  other: {
    email: `final-other-${marker}@example.test`,
    displayName: "Final Other",
    role: "REQUESTER",
  },
  initial: {
    email: `final-initial-${marker}@example.test`,
    displayName: "Initial Reviewer",
    role: "REVIEWER",
  },
  final: {
    email: `final-final-${marker}@example.test`,
    displayName: "Final Reviewer",
    role: "REVIEWER",
  },
  outsider: {
    email: `final-outsider-${marker}@example.test`,
    displayName: "Unassigned Reviewer",
    role: "REVIEWER",
  },
} as const;
type Actor = keyof typeof actors;
let server: Server, api: string;
const cookies = new Map<Actor, string>();
const fields = {
  title: "Final workflow",
  category: "ACTIVITY" as const,
  amountBaht: 125000,
};
async function start(
  finalReviewerEmail: string | undefined = actors.final.email,
) {
  const options = {
    database: db,
    appOrigin: origin,
    defaultReviewerEmail: actors.initial.email,
    finalReviewerEmail,
  };
  server = await new Promise<Server>((resolve) => {
    const s = createApp(options).listen(0, "127.0.0.1", () => resolve(s));
  });
  const a = server.address();
  assert.ok(a && typeof a !== "string");
  api = `http://127.0.0.1:${a.port}/api/expense-requests`;
}
async function stop() {
  await new Promise<void>((resolve, reject) =>
    server.close((e) => (e ? reject(e) : resolve())),
  );
}
before(async () => {
  const passwordHash = await hash(password);
  await db.user.createMany({
    data: Object.values(actors).map((a) => ({ ...a, passwordHash })),
  });
  await start();
  for (const actor of Object.keys(actors) as Actor[]) {
    const r = await fetch(api.replace("expense-requests", "auth/login"), {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ email: actors[actor].email, password }),
    });
    assert.equal(r.status, 200);
    cookies.set(actor, r.headers.get("set-cookie")!.split(";")[0]);
  }
});
after(async () => {
  try {
    await stop();
    const email = { in: Object.values(actors).map((a) => a.email) };
    await db.expenseRequest.deleteMany({
      where: {
        OR: [{ requester: { email } }, { assignedReviewer: { email } }],
      },
    });
    await db.user.deleteMany({ where: { email } });
  } finally {
    await db.$disconnect();
  }
});
function req(
  actor: Actor | undefined,
  path = "",
  method = "GET",
  body?: unknown,
  source = origin,
) {
  return fetch(api + path, {
    method,
    headers: {
      ...(actor ? { Cookie: cookies.get(actor)! } : {}),
      ...(method !== "GET" ? { Origin: source } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
async function create(overrides = {}) {
  const r = await req("owner", "", "POST", { ...fields, ...overrides });
  assert.equal(r.status, 201);
  return r.json();
}
async function detail(id: string) {
  const r = await req("owner", "/" + id);
  assert.equal(r.status, 200);
  return r.json();
}
function decision(
  actor: Actor,
  item: { id: string; revision: number },
  outcome = "APPROVED",
) {
  return req(actor, `/${item.id}/decision`, "POST", {
    decision: outcome,
    expectedRevision: item.revision,
    ...(outcome === "APPROVED" ? {} : { reason: "Please correct this" }),
  });
}
async function first(item: { id: string; revision: number }) {
  const r = await decision("initial", item);
  assert.equal(r.status, 200);
  const next = await r.json();
  assert.equal(next.status, "PENDING_FINAL_REVIEW");
  return next;
}

test("T-F07-01: missing, equal, nonexistent and non-reviewer final assignments fail with no writes", async () => {
  const before = await db.expenseRequest.count({
    where: { requester: { email: actors.owner.email } },
  });
  try {
    for (const email of [
      "",
      actors.initial.email,
      actors.owner.email,
      "missing@example.test",
    ]) {
      await stop();
      await start(email);
      assert.equal(
        (await req("owner", "", "POST", fields)).status,
        503,
        email || "missing final reviewer",
      );
    }
    assert.equal(
      await db.expenseRequest.count({
        where: { requester: { email: actors.owner.email } },
      }),
      before,
    );
  } finally {
    await stop();
    await start();
  }
});
test("T-F07-02: only second approval finalizes; ordered events retain stage/revision and no private data", async () => {
  const item = await create();
  assert.equal(item.currentStage, 1);
  assert.equal(item.approvalMode, "TWO_STAGE");
  const step = await first(item);
  assert.equal(step.currentStage, 2);
  assert.equal(step.revision, 1);
  const r = await decision("final", step);
  assert.equal(r.status, 200);
  const end = await detail(item.id);
  assert.equal(end.status, "APPROVED");
  assert.equal(end.currentStage, 2);
  assert.equal(end.revision, 2);
  assert.deepEqual(
    end.history.map((e: { type: string; stage: number; revision: number }) => [
      e.type,
      e.stage,
      e.revision,
    ]),
    [
      ["SUBMITTED", 1, 0],
      ["PENDING_FINAL_REVIEW", 1, 1],
      ["APPROVED", 2, 2],
    ],
  );
  assert.ok(
    !/password|tokenHash|requesterId|assignedReviewerId|finalReviewerId/.test(
      JSON.stringify(end),
    ),
  );
  assert.deepEqual(end.reviewers, {
    initial: "Initial Reviewer",
    final: "Final Reviewer",
  });
});
test("T-F07-03: current-stage controls, wrong principals, no-revision and Origin never mutate", async () => {
  const item = await create();
  const before = await detail(item.id);
  for (const [actor, status] of [
    [undefined, 401],
    ["owner", 403],
    ["outsider", 404],
    ["final", 409],
  ] as const) {
    assert.equal(
      (
        await req(actor, `/${item.id}/decision`, "POST", {
          decision: "APPROVED",
          expectedRevision: 0,
        })
      ).status,
      status,
    );
    assert.deepEqual(await detail(item.id), before);
  }
  assert.equal(
    (
      await req("initial", `/${item.id}/decision`, "POST", {
        decision: "APPROVED",
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await req(
        "initial",
        `/${item.id}/decision`,
        "POST",
        { decision: "APPROVED", expectedRevision: 0 },
        "https://bad.example",
      )
    ).status,
    403,
  );
  assert.deepEqual(await detail(item.id), before);
  assert.equal(
    (await (await req("initial", `/${item.id}`)).json()).canDecide,
    true,
  );
  assert.equal(
    (await (await req("final", `/${item.id}`)).json()).canDecide,
    false,
  );
  const step = await first(item);
  assert.equal((await decision("initial", step)).status, 409);
  assert.equal(
    (await (await req("final", `/${item.id}`)).json()).canDecide,
    true,
  );
});
test("T-F07-04: either current stage rejects with trimmed reason; invalid reasons are read-only", async () => {
  for (const stage of [1, 2]) {
    let item = await create();
    if (stage === 2) item = await first(item);
    const actor = stage === 1 ? "initial" : "final",
      before = await detail(item.id);
    for (const reason of ["", " ", "x".repeat(301), "bad\0reason"]) {
      assert.equal(
        (
          await req(actor, `/${item.id}/decision`, "POST", {
            decision: "REJECTED",
            expectedRevision: item.revision,
            reason,
          })
        ).status,
        400,
      );
      assert.deepEqual(await detail(item.id), before);
    }
    const r = await req(actor, `/${item.id}/decision`, "POST", {
      decision: "REJECTED",
      expectedRevision: item.revision,
      reason: "  Evidence needed  ",
    });
    assert.equal(r.status, 200);
    const end = await detail(item.id);
    assert.equal(end.status, "REJECTED");
    assert.equal(end.history.at(-1).reason, "Evidence needed");
    assert.equal(end.history.at(-1).stage, stage);
    assert.equal((await decision(actor, end)).status, 409);
  }
});
test("T-F07-05: return from either stage, save and resubmit resets stage1 and rejects old rounds", async () => {
  for (const stage of [1, 2]) {
    let item = await create();
    if (stage === 2) item = await first(item);
    const old = { ...item };
    const r = await decision(
      stage === 1 ? "initial" : "final",
      item,
      "RETURNED",
    );
    assert.equal(r.status, 200);
    item = await r.json();
    const saved = await req("owner", `/${item.id}`, "PATCH", {
      ...fields,
      title: "Corrected",
      expectedRevision: item.revision,
    });
    assert.equal(saved.status, 200);
    item = await saved.json();
    const submitted = await req("owner", `/${item.id}/resubmit`, "POST", {
      expectedRevision: item.revision,
    });
    assert.equal(submitted.status, 200);
    item = await submitted.json();
    assert.equal(item.status, "SUBMITTED");
    assert.equal(item.currentStage, 1);
    assert.equal((await decision("final", old)).status, 409);
    assert.equal((await decision("initial", old)).status, 409);
    const step = await first(item);
    assert.equal((await decision("final", step)).status, 200);
    const end = await detail(item.id);
    assert.equal(end.status, "APPROVED");
    assert.ok(end.history.some((e: { type: string }) => e.type === "RETURNED"));
  }
});
test("T-F07-06: parallel decisions at each stage append exactly one event", async () => {
  const item = await create();
  for (const [actor, revision] of [
    ["initial", 0],
    ["final", 1],
  ] as const) {
    const responses = await Promise.all([
      decision(actor, { ...item, revision }),
      decision(actor, { ...item, revision }),
    ]);
    assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409]);
    assert.equal((await detail(item.id)).history.length, revision + 2);
  }
  assert.equal((await detail(item.id)).status, "APPROVED");
});
test("T-F08-02: malformed, duplicate and forged filters rejected, anonymous remains denied", async () => {
  for (const q of [
    "status=",
    "status=UNKNOWN",
    "status=SUBMITTED&status=APPROVED",
    "status[]=APPROVED",
    "ownerId=forged",
    "status=SUBMITTED&reviewerId=x",
    "__proto__=APPROVED",
  ])
    assert.equal((await req("owner", "?" + q)).status, 400, q);
  assert.equal((await req(undefined, "?status=APPROVED")).status, 401);
});
test("T-F08-01/03/05: filters intersect owner/both-reviewer scope and preserve deterministic order", async () => {
  const item = await create({ title: "Filter scope" });
  await first(item);
  for (const actor of ["owner", "initial", "final"] as const) {
    const all = await (await req(actor)).json();
    assert.ok(all.items.some((x: { id: string }) => x.id === item.id));
    const match = await (
      await req(actor, "?status=PENDING_FINAL_REVIEW")
    ).json();
    assert.ok(match.items.some((x: { id: string }) => x.id === item.id));
    assert.ok(
      match.items.every(
        (x: { status: string }) => x.status === "PENDING_FINAL_REVIEW",
      ),
    );
    for (const status of ["SUBMITTED", "RETURNED", "APPROVED", "REJECTED"]) {
      const other = await (await req(actor, "?status=" + status)).json();
      assert.ok(
        other.items.every(
          (x: { status: string; id: string }) =>
            x.status === status && x.id !== item.id,
        ),
      );
    }
    const sorted = [...all.items].sort(
      (a, b) =>
        b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id),
    );
    assert.deepEqual(all.items, sorted);
  }
  for (const actor of ["other", "outsider"] as const) {
    assert.deepEqual(await (await req(actor)).json(), { items: [] });
    assert.deepEqual(
      await (await req(actor, "?status=PENDING_FINAL_REVIEW")).json(),
      { items: [] },
    );
    assert.equal((await req(actor, "/" + item.id)).status, 404);
  }
});
test("T-F06-05/06: only final approvals enter scoped per-category totals once", async () => {
  const initialBefore = await (await req("initial", "/summary")).json();
  const finalBefore = await (await req("final", "/summary")).json();
  assert.deepEqual(initialBefore, finalBefore);
  const item = await create({ category: "EQUIPMENT", amountBaht: 110000 });
  const step = await first(item);
  const pending = await (await req("initial", "/summary")).json();
  assert.deepEqual(
    pending.approvedAmountByCategory,
    initialBefore.approvedAmountByCategory,
  );
  assert.equal(
    pending.counts.PENDING_FINAL_REVIEW,
    initialBefore.counts.PENDING_FINAL_REVIEW + 1,
  );
  assert.equal((await decision("final", step)).status, 200);
  const end = await (await req("initial", "/summary")).json();
  assert.deepEqual(end, await (await req("final", "/summary")).json());
  assert.equal(
    end.approvedAmountByCategory.EQUIPMENT,
    initialBefore.approvedAmountByCategory.EQUIPMENT + 110000,
  );
  assert.equal(end.total, initialBefore.total + 1);
  assert.equal(end.counts.APPROVED, initialBefore.counts.APPROVED + 1);
  assert.deepEqual(await (await req("outsider", "/summary")).json(), {
    counts: {
      SUBMITTED: 0,
      RETURNED: 0,
      PENDING_FINAL_REVIEW: 0,
      APPROVED: 0,
      REJECTED: 0,
    },
    total: 0,
    approvedAmountByCategory: { EQUIPMENT: 0, ACTIVITY: 0, TRAVEL: 0 },
  });
  assert.equal((await req("owner", "/summary")).status, 403);
  assert.equal((await req(undefined, "/summary")).status, 401);
});
test("T-F07-07/NFR-02: complete workflow and summary survive new app/client; terminal legacy stays readable", async () => {
  const item = await create();
  const step = await first(item);
  assert.equal((await decision("final", step)).status, 200);
  const before = await detail(item.id),
    summary = await (await req("final", "/summary")).json();
  await stop();
  await db.$disconnect();
  db = new PrismaClient({ datasourceUrl: url });
  await start();
  assert.deepEqual(await detail(item.id), before);
  assert.deepEqual(await (await req("final", "/summary")).json(), summary);
  const owner = await db.user.findUniqueOrThrow({
      where: { email: actors.owner.email },
    }),
    reviewer = await db.user.findUniqueOrThrow({
      where: { email: actors.initial.email },
    });
  const old = await db.expenseRequest.create({
    data: {
      ...fields,
      requesterId: owner.id,
      assignedReviewerId: reviewer.id,
      status: "APPROVED",
      events: { create: { actorId: reviewer.id, type: "APPROVED" } },
    },
    include: { events: true },
  });
  const legacy = await detail(old.id);
  assert.equal(legacy.approvalMode, "LEGACY_SINGLE_STAGE");
  assert.equal(legacy.canDecide, false);
  assert.equal(
    (await decision("initial", { id: old.id, revision: 0 })).status,
    409,
  );
  assert.deepEqual(
    await db.expenseRequest.findUniqueOrThrow({
      where: { id: old.id },
      include: { events: true },
    }),
    old,
  );
});

test("T-F07-06/07: SQL rejects bypassed final approval, duplicate reviewers and old-client open inserts", async () => {
  const item = await create(),
    before = await detail(item.id);
  await assert.rejects(
    db.$executeRaw`UPDATE "ExpenseRequest" SET status='APPROVED' WHERE id=${item.id}`,
  );
  await assert.rejects(
    db.$executeRaw`UPDATE "ExpenseRequest" SET "finalReviewerId"="assignedReviewerId" WHERE id=${item.id}`,
  );
  await assert.rejects(
    db.$executeRaw`INSERT INTO "ExpenseRequest" (id,"requesterId","assignedReviewerId",title,category,"amountBaht","updatedAt") SELECT ${randomUUID()},"requesterId","assignedReviewerId",title,category,"amountBaht","updatedAt" FROM "ExpenseRequest" WHERE id=${item.id}`,
  );
  const initial = await db.user.findUniqueOrThrow({
    where: { email: actors.initial.email },
  });
  await assert.rejects(
    db.requestEvent.create({
      data: {
        requestId: item.id,
        actorId: initial.id,
        type: "APPROVED",
        stage: 2,
        revision: 0,
      },
    }),
  );
  assert.deepEqual(await detail(item.id), before);
});

test("T-F07-07: maintenance mode rejects reads/writes without changing request data", async () => {
  const item = await create(),
    before = await detail(item.id);
  const options = { database: db, appOrigin: origin, maintenanceMode: true };
  const maintenance = await new Promise<Server>((resolve) => {
    const s = createApp(options).listen(0, "127.0.0.1", () => resolve(s));
  });
  try {
    const address = maintenance.address();
    assert.ok(address && typeof address !== "string");
    for (const [path, method] of [
      ["/", "GET"],
      ["/api/auth/me", "GET"],
      ["/api/expense-requests", "POST"],
    ]) {
      const r: Response = await fetch(
        `http://127.0.0.1:${address.port}` + path,
        { method },
      );
      assert.equal(r.status, 503);
      assert.equal(r.headers.get("retry-after"), "60");
      assert.equal((await r.json()).error.code, "MAINTENANCE");
    }
    assert.deepEqual(await detail(item.id), before);
  } finally {
    await new Promise<void>((resolve, reject) =>
      maintenance.close((e) => (e ? reject(e) : resolve())),
    );
  }
});
