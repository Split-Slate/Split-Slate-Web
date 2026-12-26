import { z } from "zod";

import type {
  ExpenseMoveAdditions,
  ExpenseMovePlan,
  ExpenseMoveRecords,
} from "@/features/expenses/types/expenses.types";
import type { Expense } from "@/shared/types/domain.types";

export const moveExpenseSchema = z.object({
  destinationGroupId: z.string().min(1, "Choose a group"),
});

export type MoveExpenseValues = z.infer<typeof moveExpenseSchema>;

const nameKey = (name: string) => name.trim().toLowerCase();

// Members match by person; categories and tags match by the names that are unique within a group.
export const planExpenseMove = (
  expense: Expense,
  destinationGroupId: string,
  records: ExpenseMoveRecords,
): ExpenseMovePlan => {
  const memberIds = new Set([
    ...expense.transactions.paid.map((row) => row.memberId),
    ...expense.transactions.owes.map((row) => row.memberId),
    ...expense.splitMeta.map((row) => row.memberId),
    expense.createdBy,
  ]);
  const members = [...memberIds].map((id) => {
    const source = records.members.find(
      (member) => member.id === id && member.groupId === expense.groupId,
    );
    if (!source) throw new Error("A person in this expense could not be found");
    const existing = records.members.find(
      (member) => member.groupId === destinationGroupId && member.personId === source.personId,
    );
    return { source, existing };
  });

  const category = records.categories.find(
    (item) => item.id === expense.categoryId && item.groupId === expense.groupId,
  );
  if (!category) throw new Error("This expense's category could not be found");

  const tags = expense.tagIds.map((id) => {
    const source = records.tags.find((tag) => tag.id === id && tag.groupId === expense.groupId);
    if (!source) throw new Error("A tag on this expense could not be found");
    const existing = records.tags.find(
      (tag) => tag.groupId === destinationGroupId && nameKey(tag.name) === nameKey(source.name),
    );
    return { source, existing };
  });

  return {
    members,
    category: {
      source: category,
      existing: records.categories.find(
        (item) =>
          item.groupId === destinationGroupId && nameKey(item.name) === nameKey(category.name),
      ),
    },
    tags,
  };
};

export const expenseMoveAdditions = (plan: ExpenseMovePlan): ExpenseMoveAdditions => ({
  personIds: plan.members.filter((item) => !item.existing).map((item) => item.source.personId),
  categoryId: plan.category.existing ? null : plan.category.source.id,
  tagIds: plan.tags.filter((item) => !item.existing).map((item) => item.source.id),
});

export const sameMoveAdditions = (a: ExpenseMoveAdditions, b: ExpenseMoveAdditions): boolean => {
  const sameIds = (left: string[], right: string[]) =>
    left.length === right.length && left.every((id) => right.includes(id));
  return (
    a.categoryId === b.categoryId &&
    sameIds(a.personIds, b.personIds) &&
    sameIds(a.tagIds, b.tagIds)
  );
};

// Only references change. Saved allocations are carried over rather than recalculated.
export const remapExpense = (
  expense: Expense,
  destination: {
    groupId: string;
    memberIds: Map<string, string>;
    categoryId: string;
    tagIds: string[];
  },
): Expense => {
  const remapRow = <T extends { memberId: string }>(row: T): T => {
    const memberId = destination.memberIds.get(row.memberId);
    if (!memberId) throw new Error("A person in this expense could not be matched");
    return { ...row, memberId };
  };
  return {
    ...expense,
    groupId: destination.groupId,
    createdBy: remapRow({ memberId: expense.createdBy }).memberId,
    categoryId: destination.categoryId,
    tagIds: [...new Set(destination.tagIds)],
    splitMeta: expense.splitMeta.map(remapRow),
    transactions: {
      paid: expense.transactions.paid.map(remapRow),
      owes: expense.transactions.owes.map(remapRow),
    },
  };
};
