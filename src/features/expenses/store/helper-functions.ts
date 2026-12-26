import { v4 as uuid } from "uuid";

import { localDateTime } from "@/features/expenses/utils/expense-form-values";
import { createExpenseSchema, expenseTransactions } from "@/features/expenses/utils/expense-schema";
import {
  expenseMoveAdditions,
  planExpenseMove,
  remapExpense,
  sameMoveAdditions,
} from "@/features/expenses/utils/move-expense";
import { rankPayers } from "@/features/expenses/utils/paid-by";
import { db } from "@/shared/configs/db";
import { calculateBalances } from "@/shared/utils/balances";

import type {
  CreateExpenseInput,
  MoveExpenseInput,
} from "@/features/expenses/types/expenses.types";
import type { Category, Expense, Member, Tag } from "@/shared/types/domain.types";

const validateGroupLedger = async (groupId: string, expenses: Expense[], memberIds: string[]) => {
  const total = expenses.reduce(
    (sum, item) =>
      item.transactions.paid.reduce((subtotal, row) => subtotal + BigInt(row.amount), sum),
    0n,
  );
  if (total > BigInt(Number.MAX_SAFE_INTEGER))
    throw new Error(
      "This expense would exceed the group's supported total. Use a new group for additional expenses.",
    );
  const payments = await db.settlements.where("groupId").equals(groupId).toArray();
  calculateBalances(expenses, memberIds, payments);
};

// Called inside the expense write transaction; all checks use persisted records.
export const prepareExpense = async (input: CreateExpenseInput, existing?: Expense) => {
  const values = createExpenseSchema(input.currency).parse(input.values);
  const calculated = expenseTransactions(values, input.currency);
  const group = await db.groups.get(input.groupId);
  if (!group) throw new Error("Group not found");
  if (group.currency !== input.currency)
    throw new Error("Group currency changed. Reopen the expense form.");
  const members = await db.members.where("groupId").equals(group.id).toArray();
  const people = await db.people.toArray();
  const localUser = await db.localUser.toCollection().first();
  const creatorId =
    existing?.createdBy ?? members.find((member) => member.personId === localUser?.id)?.id;
  if (!creatorId) throw new Error("Your membership could not be found");
  const validMembers = new Set(
    members
      .filter((member) => people.some((person) => person.id === member.personId))
      .map((member) => member.id),
  );
  const referencedMembers = [
    creatorId,
    ...calculated.transactions.paid.map((row) => row.memberId),
    ...calculated.transactions.owes.map((row) => row.memberId),
  ];
  if (referencedMembers.some((id) => !validMembers.has(id)))
    throw new Error("Every payer and participant must belong to this group");
  const category = await db.categories.get(values.categoryId);
  if (
    !category ||
    category.groupId !== group.id ||
    (!category.isActive && category.id !== existing?.categoryId)
  )
    throw new Error("Choose an active category from this group");
  const tags = await db.tags.bulkGet(values.tagIds);
  if (tags.some((tag) => !tag || tag.groupId !== group.id))
    throw new Error("Choose tags from this group");
  const expense: Expense = {
    expenseId: existing?.expenseId ?? uuid(),
    groupId: group.id,
    expenseName: values.expenseName,
    ...(values.description ? { description: values.description } : {}),
    createdBy: creatorId,
    createdAt: existing?.createdAt ?? Date.now(),
    // A name-only edit must not truncate an existing timestamp's seconds/milliseconds.
    when:
      existing && localDateTime(existing.when) === values.when
        ? existing.when
        : new Date(values.when).getTime(),
    categoryId: category.id,
    tagIds: values.tagIds,
    attachmentIds: existing?.attachmentIds ?? [],
    splitType: values.splitType,
    ...calculated,
  };
  const previous = await db.expenses.where("groupId").equals(group.id).toArray();
  const next = [...previous.filter((item) => item.expenseId !== expense.expenseId), expense];
  await validateGroupLedger(
    group.id,
    next,
    members.map((member) => member.id),
  );
  const frequentPayerIds = rankPayers(
    members.map((member) => ({
      id: member.id,
      name: people.find((person) => person.id === member.personId)?.name ?? "",
    })),
    next,
  );
  return { expense, frequentPayerIds };
};

export const requireExpense = async (expenseId: string, groupId: string): Promise<Expense> => {
  const expense = await db.expenses.get(expenseId);
  if (!expense || expense.groupId !== groupId) throw new Error("Expense not found in this group");
  return expense;
};

export const remainingPayerRanking = async (
  groupId: string,
  expenseIds: readonly string[],
): Promise<string[]> => {
  const removedIds = new Set(expenseIds);
  const members = await db.members.where("groupId").equals(groupId).toArray();
  const people = await db.people.toArray();
  const expenses = await db.expenses.where("groupId").equals(groupId).toArray();
  return rankPayers(
    members.map((member) => ({
      id: member.id,
      name: people.find((person) => person.id === member.personId)?.name ?? "",
    })),
    expenses.filter((expense) => !removedIds.has(expense.expenseId)),
  );
};

// Called inside the move transaction, before any write.
export const prepareExpenseMove = async (input: MoveExpenseInput) => {
  const { groupId, destinationGroupId } = input;
  if (groupId === destinationGroupId) throw new Error("Choose a different group");
  const existing = await requireExpense(input.expenseId, groupId);
  const source = await db.groups.get(groupId);
  const destination = await db.groups.get(destinationGroupId);
  if (!source || !destination) throw new Error("Group not found");
  if (source.currency !== destination.currency)
    throw new Error("Both groups must use the same currency");

  const groupIds = [groupId, destinationGroupId];
  const groupMembers = await db.members.where("groupId").anyOf(groupIds).toArray();
  const plan = planExpenseMove(existing, destinationGroupId, {
    members: groupMembers,
    categories: await db.categories.where("groupId").anyOf(groupIds).toArray(),
    tags: await db.tags.where("groupId").anyOf(groupIds).toArray(),
  });
  // Never add something the confirmation did not list.
  if (!sameMoveAdditions(expenseMoveAdditions(plan), input.confirmedAdditions))
    throw new Error("These groups changed. Close this, reload, and try again.");
  const people = await db.people.bulkGet(plan.members.map((item) => item.source.personId));
  if (people.some((person) => !person)) throw new Error("A person in this expense is missing");

  const newMembers: Member[] = [];
  const memberIds = new Map<string, string>();
  for (const { source: member, existing: match } of plan.members) {
    const target = match ?? { id: uuid(), groupId: destinationGroupId, personId: member.personId };
    if (!match) newMembers.push(target);
    memberIds.set(member.id, target.id);
  }
  const category: Category = plan.category.existing ?? {
    ...plan.category.source,
    id: uuid(),
    groupId: destinationGroupId,
    isActive: true,
  };
  const newTags: Tag[] = [];
  const tagIds = plan.tags.map(({ source: tag, existing: match }) => {
    const target = match ?? { ...tag, id: uuid(), groupId: destinationGroupId };
    if (!match) newTags.push(target);
    return target.id;
  });
  const expense = remapExpense(existing, {
    groupId: destinationGroupId,
    memberIds,
    categoryId: category.id,
    tagIds,
  });

  const memberIdsOf = (id: string) =>
    [...groupMembers, ...newMembers]
      .filter((member) => member.groupId === id)
      .map((member) => member.id);
  const sourceExpenses = await db.expenses.where("groupId").equals(groupId).toArray();
  const destinationExpenses = await db.expenses
    .where("groupId")
    .equals(destinationGroupId)
    .toArray();
  await validateGroupLedger(
    groupId,
    sourceExpenses.filter((item) => item.expenseId !== existing.expenseId),
    memberIdsOf(groupId),
  );
  await validateGroupLedger(
    destinationGroupId,
    [...destinationExpenses, expense],
    memberIdsOf(destinationGroupId),
  );
  return {
    source,
    destination,
    existing,
    expense,
    newMembers,
    newCategories: plan.category.existing ? [] : [category],
    newTags,
  };
};
