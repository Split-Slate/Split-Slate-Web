import { writeActivity } from "@/features/activity/utils/activity-events";
import { db } from "@/shared/configs/db";
import { calculateBalances } from "@/shared/utils/balances";
import {
  prepareExpense,
  prepareExpenseMove,
  remainingPayerRanking,
  requireExpense,
} from "@/features/expenses/store/helper-functions";

import type { SliceCreator } from "@/shared/configs/store/types";
import type { ExpensesSlice } from "@/features/expenses/types/expenses.types";
import type { ActivityEvent, Expense } from "@/shared/types/domain.types";

const recordExpense = async (
  expense: Expense,
  action: ActivityEvent["action"],
  label = expense.expenseName,
) => {
  const group = await db.groups.get(expense.groupId);
  const category = await db.categories.get(expense.categoryId);
  return writeActivity({
    group,
    kind: "expense",
    action,
    label,
    icon: category?.icon ?? group?.icon,
    subjectId: expense.expenseId,
    amount: expense.transactions.paid.reduce((sum, row) => sum + row.amount, 0),
  });
};

export const createExpensesSlice: SliceCreator<ExpensesSlice> = (set, get) => ({
  addExpense: async (input) => {
    const result = await db.transaction(
      "rw",
      [
        db.groups,
        db.members,
        db.people,
        db.localUser,
        db.categories,
        db.tags,
        db.expenses,
        db.settlements,
        db.activityEvents,
      ],
      async () => {
        const prepared = await prepareExpense(input);
        await db.expenses.add(prepared.expense);
        await db.groups.update(input.groupId, { frequentPayerIds: prepared.frequentPayerIds });
        return { ...prepared, event: await recordExpense(prepared.expense, "created") };
      },
    );
    set((state) => ({
      expenses: [...state.expenses, result.expense],
      activityEvents: [...state.activityEvents, result.event],
      groups: state.groups.map((group) =>
        group.id === input.groupId
          ? { ...group, frequentPayerIds: result.frequentPayerIds }
          : group,
      ),
    }));
    return result.expense;
  },
  updateExpense: async (expenseId, input) => {
    const result = await db.transaction(
      "rw",
      [
        db.groups,
        db.members,
        db.people,
        db.localUser,
        db.categories,
        db.tags,
        db.expenses,
        db.settlements,
        db.activityEvents,
      ],
      async () => {
        const existing = await requireExpense(expenseId, input.groupId);
        const prepared = await prepareExpense(input, existing);
        await db.expenses.put(prepared.expense);
        await db.groups.update(input.groupId, { frequentPayerIds: prepared.frequentPayerIds });
        return { ...prepared, event: await recordExpense(prepared.expense, "updated") };
      },
    );
    set((state) => ({
      expenses: [
        ...state.expenses.filter((expense) => expense.expenseId !== expenseId),
        result.expense,
      ],
      activityEvents: [...state.activityEvents, result.event],
      groups: state.groups.map((group) =>
        group.id === input.groupId
          ? { ...group, frequentPayerIds: result.frequentPayerIds }
          : group,
      ),
    }));
    return result.expense;
  },
  updateExpenseDetails: async (expenseId, groupId, patch) => {
    const result = await db.transaction(
      "rw",
      [db.groups, db.expenses, db.categories, db.tags, db.activityEvents],
      async () => {
        const existing = await requireExpense(expenseId, groupId);
        const changes: { categoryId?: string; tagIds?: string[] } = {};
        if (patch.categoryId !== undefined) {
          const category = await db.categories.get(patch.categoryId);
          if (
            !category ||
            category.groupId !== groupId ||
            (!category.isActive && category.id !== existing.categoryId)
          )
            throw new Error("Choose an active category from this group");
          changes.categoryId = category.id;
        }
        if (patch.tagIds !== undefined) {
          if (new Set(patch.tagIds).size !== patch.tagIds.length) throw new Error("Duplicate tag");
          const tags = await db.tags.bulkGet(patch.tagIds);
          if (tags.some((tag) => !tag || tag.groupId !== groupId))
            throw new Error("Choose tags from this group");
          changes.tagIds = patch.tagIds.slice();
        }
        if (!Object.keys(changes).length) return { updated: existing, event: null };
        await db.expenses.update(expenseId, changes);
        const updated = { ...existing, ...changes };
        return { updated, event: await recordExpense(updated, "updated") };
      },
    );
    set((state) => ({
      expenses: state.expenses.map((expense) =>
        expense.expenseId === expenseId ? result.updated : expense,
      ),
      activityEvents: result.event ? [...state.activityEvents, result.event] : state.activityEvents,
    }));
    return result.updated;
  },
  moveExpense: async (input) => {
    const { expenseId, groupId, destinationGroupId } = input;
    const result = await db.transaction(
      "rw",
      [
        db.groups,
        db.members,
        db.people,
        db.categories,
        db.tags,
        db.expenses,
        db.settlements,
        db.activityEvents,
      ],
      async () => {
        const prepared = await prepareExpenseMove(input);
        const { source, destination, existing, expense } = prepared;
        const events: ActivityEvent[] = [];
        for (const member of prepared.newMembers) {
          const person = await db.people.get(member.personId);
          await db.members.add(member);
          events.push(
            await writeActivity({
              group: destination,
              kind: "member",
              action: "created",
              label: person?.name ?? "Member",
              icon: person?.icon,
              subjectId: member.id,
            }),
          );
        }
        for (const category of prepared.newCategories) {
          await db.categories.add(category);
          events.push(
            await writeActivity({
              group: destination,
              kind: "category",
              action: "created",
              label: category.name,
              icon: category.icon,
              subjectId: category.id,
            }),
          );
        }
        for (const tag of prepared.newTags) {
          await db.tags.add(tag);
          events.push(
            await writeActivity({
              group: destination,
              kind: "tag",
              action: "created",
              label: tag.name,
              subjectId: tag.id,
            }),
          );
        }
        // The expense keeps its ID, so receipts stay attached through their expenseId index.
        await db.expenses.put(expense);
        const name = expense.expenseName;
        events.push(
          await recordExpense(existing, "updated", `${name} moved to ${destination.name}`),
          await recordExpense(expense, "updated", `${name} moved from ${source.name}`),
        );
        const rankings = new Map([
          [groupId, await remainingPayerRanking(groupId, [])],
          [destinationGroupId, await remainingPayerRanking(destinationGroupId, [])],
        ]);
        for (const [id, frequentPayerIds] of rankings)
          await db.groups.update(id, { frequentPayerIds });
        return { ...prepared, events, rankings };
      },
    );
    set((state) => ({
      expenses: state.expenses.map((expense) =>
        expense.expenseId === expenseId ? result.expense : expense,
      ),
      members: [...state.members, ...result.newMembers],
      categories: [...state.categories, ...result.newCategories],
      tags: [...state.tags, ...result.newTags],
      activityEvents: [...state.activityEvents, ...result.events],
      groups: state.groups.map((group) => {
        const frequentPayerIds = result.rankings.get(group.id);
        return frequentPayerIds ? { ...group, frequentPayerIds } : group;
      }),
    }));
    return result.expense;
  },
  removeExpense: async (expenseId, groupId) => {
    await get().removeExpenses([expenseId], groupId);
  },
  removeExpenses: async (expenseIds, groupId) => {
    const ids = [...expenseIds];
    const removedIds = new Set(ids);
    if (!ids.length) throw new Error("Select at least one expense");
    if (removedIds.size !== ids.length) throw new Error("Duplicate expense selection");
    const result = await db.transaction(
      "rw",
      [
        db.groups,
        db.members,
        db.people,
        db.categories,
        db.expenses,
        db.settlements,
        db.attachments,
        db.activityEvents,
      ],
      async () => {
        const expenses: Expense[] = [];
        for (const id of ids) expenses.push(await requireExpense(id, groupId));
        if (!(await db.groups.get(groupId))) throw new Error("Group not found");
        const ranking = await remainingPayerRanking(groupId, ids);
        const remaining = (await db.expenses.where("groupId").equals(groupId).toArray()).filter(
          (item) => !removedIds.has(item.expenseId),
        );
        const payments = await db.settlements.where("groupId").equals(groupId).toArray();
        const members = await db.members.where("groupId").equals(groupId).toArray();
        calculateBalances(
          remaining,
          members.map((member) => member.id),
          payments,
        );
        const events: ActivityEvent[] = [];
        for (const expense of expenses) {
          // The owner index also catches receipts omitted from attachmentIds.
          await db.attachments.where("expenseId").equals(expense.expenseId).delete();
          await db.expenses.delete(expense.expenseId);
          events.push(await recordExpense(expense, "deleted"));
        }
        await db.groups.update(groupId, { frequentPayerIds: ranking });
        return { frequentPayerIds: ranking, events };
      },
    );
    set((state) => ({
      expenses: state.expenses.filter((expense) => !removedIds.has(expense.expenseId)),
      activityEvents: [...state.activityEvents, ...result.events],
      groups: state.groups.map((group) =>
        group.id === groupId ? { ...group, frequentPayerIds: result.frequentPayerIds } : group,
      ),
    }));
  },
});
