import { ExpenseStatus, type ExpenseRequest, type Prisma, type PrismaClient, type User } from "@prisma/client";
import { Router, type Request, type Response } from "express";
import { readSessionUser, requireSameOrigin } from "./auth.js";
import { expenseValidationMessage, parseDecisionInput, parseExpenseInput, parseReturnedInput } from "./expense-input.js";

const listFields = {
  id: true, title: true, category: true, amountBaht: true, status: true, revision: true, createdAt: true, currentStage: true,
} as const;

const detailFields = {
  ...listFields,
  updatedAt: true,
  requesterId: true, assignedReviewerId: true, finalReviewerId: true,
  assignedReviewer: { select: { displayName: true } },
  finalReviewer: { select: { displayName: true } },
  events: {
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { type: true, createdAt: true, reason: true, stage: true, revision: true, actor: { select: { displayName: true } } },
  },
} satisfies Prisma.ExpenseRequestSelect;

type SessionUser = NonNullable<Awaited<ReturnType<typeof readSessionUser>>>;
type ExpenseResponse = Response<unknown, { user: SessionUser }>;

export function canDecideExpense(
  user: Pick<User, "id" | "role">,
  expense: Pick<ExpenseRequest, "requesterId" | "assignedReviewerId"> & Partial<Pick<ExpenseRequest, "finalReviewerId" | "currentStage" | "status">>,
) {
  if (user.role !== "REVIEWER" || expense.requesterId === user.id) return false;
  if (expense.status && expense.status !== "SUBMITTED" && expense.status !== "PENDING_FINAL_REVIEW") return false;
  return expense.currentStage === 2
    ? expense.status === "PENDING_FINAL_REVIEW" && expense.finalReviewerId === user.id
    : expense.assignedReviewerId === user.id;
}

function visibleTo(user: SessionUser): Prisma.ExpenseRequestWhereInput {
  return user.role === "REQUESTER" ? { requesterId: user.id }
    : { OR: [{ assignedReviewerId: user.id }, { finalReviewerId: user.id }] };
}

function toDetail(
  { events, requesterId, assignedReviewerId, finalReviewerId, assignedReviewer, finalReviewer, ...fields }: Prisma.ExpenseRequestGetPayload<{ select: typeof detailFields }>,
  user: SessionUser,
) {
  return {
    ...fields,
    approvalMode: finalReviewerId ? "TWO_STAGE" : "LEGACY_SINGLE_STAGE",
    canDecide: !!finalReviewerId && canDecideExpense(user, { requesterId, assignedReviewerId, finalReviewerId, ...fields }),
    reviewers: { initial: assignedReviewer.displayName, final: finalReviewer?.displayName ?? null },
    history: events.map(({ actor, ...event }) => ({ ...event, actorDisplayName: actor.displayName })),
  };
}

export function createExpenseRouter(database: PrismaClient, appOrigin: string, defaultReviewerEmail?: string, finalReviewerEmail?: string) {
  const expenses = Router();
  const reviewerEmail = defaultReviewerEmail?.trim().toLowerCase();
  const finalEmail = finalReviewerEmail?.trim().toLowerCase();

  expenses.use(async (request, response: ExpenseResponse, next) => {
    const user = await readSessionUser(database, request);
    if (!user) {
      response.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Log in to continue." } });
      return;
    }
    response.locals.user = user;
    next();
  });

  expenses.post("/", requireSameOrigin(appOrigin), async (request, response: ExpenseResponse) => {
    const user = response.locals.user;
    if (user.role !== "REQUESTER") {
      response.status(403).json({ error: { code: "FORBIDDEN", message: "Only requesters can submit expenses." } });
      return;
    }
    const input = parseExpenseInput(request.body);
    if (!input) {
      response.status(400).json({
        error: { code: "INVALID_INPUT", message: expenseValidationMessage(request.body) },
      });
      return;
    }

    const expense = await database.$transaction(async (transaction) => {
      if (!reviewerEmail || !finalEmail || reviewerEmail === finalEmail) return null;
      const reviewer = await transaction.user.findUnique({
        where: { email: reviewerEmail, role: "REVIEWER" },
        select: { id: true },
      });
      const finalReviewer = await transaction.user.findUnique({
        where: { email: finalEmail, role: "REVIEWER" }, select: { id: true },
      });
      if (!reviewer || !finalReviewer || reviewer.id === user.id || finalReviewer.id === user.id || reviewer.id === finalReviewer.id) return null;

      return transaction.expenseRequest.create({
        data: {
          ...input,
          requesterId: user.id,
          assignedReviewerId: reviewer.id, finalReviewerId: finalReviewer.id, currentStage: 1,
          events: { create: { type: "SUBMITTED", actorId: user.id, stage: 1, revision: 0 } },
        },
        select: detailFields,
      });
    });
    if (!expense) {
      response.status(503).json({ error: { code: "REVIEWER_UNAVAILABLE", message: "No reviewer is available for new requests." } });
      return;
    }
    response.status(201).json(toDetail(expense, user));
  });

  expenses.get("/", async (request, response: ExpenseResponse) => {
    // Read the original query to reject repeated/structured keys consistently.
    const query = new URL(request.originalUrl, "http://localhost").searchParams;
    const keys = [...query.keys()];
    const status = query.get("status");
    if (keys.length > 1 || keys.some(key => key !== "status") ||
        (status !== null && !Object.values(ExpenseStatus).includes(status as ExpenseStatus))) {
      response.status(400).json({ error: { code: "INVALID_INPUT", message: "Choose one supported status or omit the filter." } });
      return;
    }
    const items = await database.expenseRequest.findMany({
      where: { ...visibleTo(response.locals.user), ...(status === null ? {} : { status: status as ExpenseStatus }) },
      select: listFields,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    response.json({ items });
  });

  expenses.get("/summary", async (request, response: ExpenseResponse) => {
    const user = response.locals.user;
    if (user.role !== "REVIEWER") {
      response.status(403).json({ error: { code: "FORBIDDEN", message: "Only reviewers can read summaries." } });
      return;
    }
    if (Object.keys(request.query).length) {
      response.status(400).json({ error: { code: "INVALID_INPUT", message: "Summary does not accept query parameters." } });
      return;
    }
    const counts = { SUBMITTED: 0, RETURNED: 0, PENDING_FINAL_REVIEW: 0, APPROVED: 0, REJECTED: 0 };
    const approvedAmountByCategory = { EQUIPMENT: 0, ACTIVITY: 0, TRAVEL: 0 };
    const groups = await database.expenseRequest.groupBy({
      by: ["status", "category"], where: visibleTo(user), _count: { _all: true }, _sum: { amountBaht: true },
    });
    for (const group of groups) {
      counts[group.status] += group._count._all;
      if (group.status === "APPROVED") approvedAmountByCategory[group.category] += group._sum.amountBaht ?? 0;
    }
    response.setHeader("Cache-Control", "private, no-store");
    response.json({ counts, total: Object.values(counts).reduce((sum, count) => sum + count, 0), approvedAmountByCategory });
  });

  expenses.post("/:id/decision", requireSameOrigin(appOrigin), async (request, response: ExpenseResponse) => {
    const user = response.locals.user;
    if (user.role !== "REVIEWER") {
      response.status(403).json({ error: { code: "FORBIDDEN", message: "Only assigned reviewers can decide requests." } });
      return;
    }
    const { id } = request.params;
    const input = parseDecisionInput(request.body);
    if (typeof id !== "string" || id.includes("\0") || !input) {
      response.status(400).json({
        error: { code: "INVALID_INPUT", message: "Choose Approve, Reject or Return. A rejection needs a reason of 1–300 characters; a return also needs a reason and current revision." },
      });
      return;
    }
    const result = await database.$transaction(async (transaction) => {
      const expense = await transaction.expenseRequest.findFirst({
        where: { id, ...visibleTo(user) },
        select: { requesterId: true, assignedReviewerId: true, finalReviewerId: true, currentStage: true, status: true, revision: true },
      });
      if (!expense) {
        return { status: 404, error: { code: "NOT_FOUND", message: "Expense request not found." } };
      }
      if (expense.requesterId === user.id) {
        return { status: 403, error: { code: "FORBIDDEN", message: "You cannot decide your own request." } };
      }
      if (expense.revision >= 2_147_483_647) {
        return { status: 409, error: { code: "INVALID_STATE", message: "This request cannot be changed further." } };
      }
      if (input.expectedRevision === undefined) {
        return { status: 409, error: { code: "INVALID_STATE", message: "Reload the request and send its current revision." } };
      }
      if (!canDecideExpense(user, expense)) {
        return { status: 409, error: { code: "INVALID_STATE", message: "This request has already been decided or belongs to another stage. Review its latest status." } };
      }
      if (!expense.finalReviewerId) {
        return { status: 503, error: { code: "REVIEWER_UNAVAILABLE", message: "This legacy request must be upgraded before a decision." } };
      }
      const initialApproval = input.decision === "APPROVED" && expense.currentStage === 1;
      const nextStatus = initialApproval ? "PENDING_FINAL_REVIEW" as const : input.decision;
      const updated = await transaction.expenseRequest.updateMany({
        where: { id, ...visibleTo(user), status: expense.status, currentStage: expense.currentStage, revision: input.expectedRevision },
        data: { status: nextStatus, ...(initialApproval ? { currentStage: 2 } : {}), revision: { increment: 1 } },
      });
      if (updated.count === 0) {
        return { status: 409, error: { code: "INVALID_STATE", message: "This request has already been decided. Review its latest status." } };
      }
      await transaction.requestEvent.create({
        data: { requestId: id, actorId: user.id, type: nextStatus, reason: input.reason, stage: expense.currentStage, revision: input.expectedRevision + 1 },
      });
      const saved = await transaction.expenseRequest.findUniqueOrThrow({ where: { id }, select: detailFields });
      return { expense: saved };
    });
    if (result.error) {
      response.status(result.status).json({ error: result.error });
      return;
    }
    response.json(toDetail(result.expense, user));
  });

  async function changeReturned(request: Request, response: ExpenseResponse, edit: boolean) {
    const user = response.locals.user;
    if (user.role !== "REQUESTER") {
      response.status(403).json({ error: { code: "FORBIDDEN", message: "Only request owners can edit or resubmit." } });
      return;
    }
    const id = request.params.id;
    const input = parseReturnedInput(request.body, edit);
    if (typeof id !== "string" || id.includes("\0") || !input) {
      response.status(400).json({ error: { code: "INVALID_INPUT", message: "Enter valid saved fields and the current request revision." + (edit ? " " + expenseValidationMessage(request.body) : "") } });
      return;
    }
    const result = await database.$transaction(async transaction => {
      const expense = await transaction.expenseRequest.findFirst({
        where: { id, requesterId: user.id }, select: { revision: true, currentStage: true, finalReviewerId: true, status: true },
      });
      if (!expense) return { status: 404, error: { code: "NOT_FOUND", message: "Expense request not found." } };
      if (expense.revision >= 2_147_483_647) return { status: 409, error: { code: "INVALID_STATE", message: "This request cannot be changed further." } };
      if (expense.status !== "RETURNED") return { status: 409, error: { code: "INVALID_STATE", message: "This request is not returned. Reload its latest details." } };
      if (!expense.finalReviewerId) return { status: 503, error: { code: "REVIEWER_UNAVAILABLE", message: "This legacy request must be upgraded before editing." } };
      const updated = await transaction.expenseRequest.updateMany({
        where: { id, requesterId: user.id, status: "RETURNED", revision: input.expectedRevision },
        data: { ...input.fields, ...(!edit ? { status: "SUBMITTED" as const, currentStage: 1 } : {}), revision: { increment: 1 } },
      });
      if (!updated.count) return { status: 409, error: { code: "INVALID_STATE", message: "This request changed or is not returned. Reload its latest details." } };
      await transaction.requestEvent.create({ data: { requestId: id, actorId: user.id, type: edit ? "EDITED" : "RESUBMITTED", stage: edit ? expense.currentStage : 1, revision: input.expectedRevision + 1 } });
      return { expense: await transaction.expenseRequest.findUniqueOrThrow({ where: { id }, select: detailFields }) };
    });
    if (result.error) response.status(result.status).json({ error: result.error });
    else response.json(toDetail(result.expense, user));
  }
  expenses.patch("/:id", requireSameOrigin(appOrigin), (request, response: ExpenseResponse) => changeReturned(request, response, true));
  expenses.post("/:id/resubmit", requireSameOrigin(appOrigin), (request, response: ExpenseResponse) => changeReturned(request, response, false));

  expenses.get("/:id", async (request, response: ExpenseResponse) => {
    const user = response.locals.user;
    const { id } = request.params;
    if (id.includes("\0")) {
      response.status(400).json({ error: { code: "INVALID_INPUT", message: "Invalid expense request ID." } });
      return;
    }
    const expense = await database.expenseRequest.findFirst({
      where: { id, ...visibleTo(response.locals.user) },
      select: detailFields,
    });
    if (!expense) {
      response.status(404).json({ error: { code: "NOT_FOUND", message: "Expense request not found." } });
      return;
    }
    response.json(toDetail(expense, user));
  });

  return expenses;
}
