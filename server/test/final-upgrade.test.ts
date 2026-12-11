import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, mkdir, copyFile, cp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { PrismaClient } from "@prisma/client";
import { verifyLab7Target } from "./lab7-fixtures.js";
import {
  assertNoLegacyOpenRequests,
  upgradeOpenReviewers,
} from "../src/upgrade-reviewers.js";
const run = promisify(execFile);

test("T-F07-07: actual populated four-migration upgrade preserves records/events; guarded backfill is dry-runnable and idempotent", async () => {
  const root = new PrismaClient({
    datasourceUrl: process.env.TEST_DATABASE_URL,
  });
  const schema = "final_upgrade_" + randomUUID().replaceAll("-", "");
  const directory = await mkdtemp(join(tmpdir(), "club-final-upgrade-"));
  let db: PrismaClient | undefined;
  try {
    await verifyLab7Target(root);
    await root.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
    const scoped = new URL(process.env.TEST_DATABASE_URL!);
    scoped.searchParams.set("schema", schema);
    db = new PrismaClient({ datasourceUrl: scoped.toString() });
    await copyFile("prisma/schema.prisma", join(directory, "schema.prisma"));
    await mkdir(join(directory, "migrations"));
    await copyFile(
      "prisma/migrations/migration_lock.toml",
      join(directory, "migrations/migration_lock.toml"),
    );
    const historical = [
      "20261106000000_auth_foundation",
      "20261107000000_expense_requests",
      "20261124000000_return_resubmit",
      "20261127000000_category_amount_limits",
    ];
    for (const name of historical)
      await cp(
        join("prisma/migrations", name),
        join(directory, "migrations", name),
        { recursive: true },
      );
    const migrate = () =>
      run(
        process.execPath,
        [
          "node_modules/prisma/build/index.js",
          "migrate",
          "deploy",
          "--schema",
          join(directory, "schema.prisma"),
        ],
        { env: { ...process.env, DATABASE_URL: scoped.toString() } },
      );
    await migrate();
    const owner = randomUUID(),
      initial = randomUUID(),
      final = randomUUID();
    const finalEmail = `upgrade-final-${schema}@example.test`;
    await db.$executeRaw`INSERT INTO "User" (id,email,"displayName","passwordHash",role) VALUES
      (${owner},${`owner-${schema}@example.test`},'Upgrade owner','unused','REQUESTER'),
      (${initial},${`initial-${schema}@example.test`},'Upgrade initial','unused','REVIEWER'),
      (${final},${finalEmail},'Upgrade final','unused','REVIEWER')`;
    for (const status of ["SUBMITTED", "RETURNED", "APPROVED", "REJECTED"]) {
      const id = randomUUID();
      await db.$executeRaw`INSERT INTO "ExpenseRequest" (id,"requesterId","assignedReviewerId",title,category,"amountBaht",status,revision,"createdAt","updatedAt")
        VALUES (${id},${owner},${initial},${"Legacy " + status},'ACTIVITY',250,${status}::"ExpenseStatus",3,'2026-11-26T10:00:00Z','2026-11-27T10:00:00Z')`;
      await db.$executeRaw`INSERT INTO "RequestEvent" (id,"requestId","actorId",type,reason,"createdAt") VALUES
        (${randomUUID()},${id},${owner},'SUBMITTED',NULL,'2026-11-26T10:00:00Z'),
        (${randomUUID()},${id},${initial},'RETURNED','Historical reason','2026-11-27T10:00:00Z')`;
    }
    const records = () =>
      db!
        .$queryRaw`SELECT id,"requesterId","assignedReviewerId",title,category,"amountBaht",status,revision,"createdAt","updatedAt" FROM "ExpenseRequest" ORDER BY id`;
    const events = () =>
      db!
        .$queryRaw`SELECT id,"requestId","actorId",type,reason,"createdAt" FROM "RequestEvent" ORDER BY id`;
    const checksums = () =>
      db!.$queryRaw<
        { migration_name: string; checksum: string }[]
      >`SELECT migration_name,checksum FROM "_prisma_migrations" ORDER BY migration_name`;
    const original = await records(),
      oldEvents = await events(),
      hashes = await checksums();
    for (const name of [
      "20261210000000_two_stage_enums",
      "20261210000100_two_stage_workflow",
      "20261210000200_guard_legacy_writes",
    ])
      await cp(
        join("prisma/migrations", name),
        join(directory, "migrations", name),
        { recursive: true },
      );
    await migrate();
    assert.deepEqual(await records(), original);
    assert.deepEqual(await events(), oldEvents);
    assert.deepEqual((await checksums()).slice(0, 4), hashes);
    await assert.rejects(assertNoLegacyOpenRequests(db), /Unupgraded/);
    for (const email of [
      undefined,
      `missing-${schema}@example.test`,
      `initial-${schema}@example.test`,
      `owner-${schema}@example.test`,
    ]) {
      await assert.rejects(
        upgradeOpenReviewers(db, email, true),
        /explicit distinct REVIEWER/,
      );
      assert.equal(
        await db.expenseRequest.count({
          where: { finalReviewerId: { not: null } },
        }),
        0,
      );
    }
    assert.deepEqual(await upgradeOpenReviewers(db, finalEmail), {
      candidates: 2,
      updated: 0,
      dryRun: true,
    });
    assert.equal(
      await db.expenseRequest.count({
        where: { finalReviewerId: { not: null } },
      }),
      0,
    );
    assert.deepEqual(await upgradeOpenReviewers(db, finalEmail, true), {
      candidates: 2,
      updated: 2,
      dryRun: false,
    });
    assert.deepEqual(await upgradeOpenReviewers(db, finalEmail, true), {
      candidates: 0,
      updated: 0,
      dryRun: false,
    });
    await assertNoLegacyOpenRequests(db);
    const [constraint] = await db.$queryRaw<
      { convalidated: boolean }[]
    >`SELECT convalidated FROM pg_constraint WHERE conrelid='"ExpenseRequest"'::regclass AND conname='ExpenseRequest_open_reviewers_check'`;
    assert.equal(constraint.convalidated, true);
    assert.deepEqual(await records(), original);
    assert.deepEqual(await events(), oldEvents);
    const rows = await db.expenseRequest.findMany();
    for (const row of rows)
      assert.equal(
        row.finalReviewerId,
        ["SUBMITTED", "RETURNED"].includes(row.status) ? final : null,
      );
    assert.equal(
      await db.requestEvent.count({ where: { revision: { not: null } } }),
      0,
    );
    // Read the same data through a fresh client after disconnecting.
    await db.$disconnect();
    db = new PrismaClient({ datasourceUrl: scoped.toString() });
    assert.deepEqual(await records(), original);
    assert.deepEqual(await events(), oldEvents);
  } finally {
    await db?.$disconnect();
    await root.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await root.$disconnect();
    await rm(directory, { recursive: true, force: true });
  }
});
