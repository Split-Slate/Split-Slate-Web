import { describe, expect, it } from "vitest";

import {
  expenseMoveAdditions,
  moveExpenseSchema,
  planExpenseMove,
  remapExpense,
  sameMoveAdditions,
} from "@/features/expenses/utils/move-expense";

import type { ExpenseMoveRecords } from "@/features/expenses/types/expenses.types";
import type { Expense } from "@/shared/types/domain.types";

const expense: Expense = {
  expenseId: "dinner",
  groupId: "trip",
  expenseName: "Dinner",
  createdBy: "a",
  categoryId: "food",
  createdAt: 1,
  when: 2,
  splitType: "shares",
  splitMeta: [
    { memberId: "a", value: "1" },
    { memberId: "b", value: "2.000001" },
  ],
  transactions: {
    paid: [{ memberId: "b", amount: 100 }],
    owes: [
      { memberId: "a", amount: 33 },
      { memberId: "b", amount: 67 },
    ],
  },
  tagIds: ["fun", "work"],
  attachmentIds: ["receipt"],
};

const records = (): ExpenseMoveRecords => ({
  members: [
    { id: "a", groupId: "trip", personId: "self" },
    { id: "b", groupId: "trip", personId: "friend" },
    { id: "x", groupId: "goa", personId: "self" },
  ],
  categories: [
    { id: "food", groupId: "trip", name: "Food", icon: "f", isActive: true },
    { id: "goa-food", groupId: "goa", name: " fOOD ", icon: "g", isActive: true },
  ],
  tags: [
    { id: "fun", groupId: "trip", name: "Fun", color: "#111111" },
    { id: "work", groupId: "trip", name: "Work", color: "#222222" },
    { id: "goa-fun", groupId: "goa", name: "FUN", color: "#333333" },
  ],
});

describe("planExpenseMove", () => {
  it("matches people by contact and categories/tags by case-insensitive name", () => {
    const plan = planExpenseMove(expense, "goa", records());
    expect(plan.category.existing?.id).toBe("goa-food");
    expect(expenseMoveAdditions(plan)).toEqual({
      personIds: ["friend"],
      categoryId: null,
      tagIds: ["work"],
    });
  });
  it("ignores uninvolved source members", () => {
    const data = records();
    data.members.push({ id: "c", groupId: "trip", personId: "other" });
    expect(expenseMoveAdditions(planExpenseMove(expense, "goa", data)).personIds).toEqual([
      "friend",
    ]);
  });
  it.each(["members", "categories", "tags"] as const)("rejects missing source %s", (key) => {
    expect(() => planExpenseMove(expense, "goa", { ...records(), [key]: [] })).toThrow(
      /could not be found/u,
    );
  });
});

describe("remapExpense", () => {
  const destination = {
    groupId: "goa",
    memberIds: new Map([
      ["a", "x"],
      ["b", "y"],
    ]),
    categoryId: "goa-food",
    tagIds: ["goa-fun", "goa-work"],
  };
  it("changes references only, keeping amounts, ratios, dates, and receipts", () => {
    expect(remapExpense(expense, destination)).toEqual({
      ...expense,
      groupId: "goa",
      createdBy: "x",
      categoryId: "goa-food",
      tagIds: ["goa-fun", "goa-work"],
      splitMeta: [
        { memberId: "x", value: "1" },
        { memberId: "y", value: "2.000001" },
      ],
      transactions: {
        paid: [{ memberId: "y", amount: 100 }],
        owes: [
          { memberId: "x", amount: 33 },
          { memberId: "y", amount: 67 },
        ],
      },
    });
    expect(expense.groupId).toBe("trip");
  });
  it("rejects an unmapped person", () => {
    expect(() =>
      remapExpense(expense, { ...destination, memberIds: new Map([["a", "x"]]) }),
    ).toThrow("could not be matched");
  });
});

it("compares additions regardless of order", () => {
  const a = { personIds: ["1", "2"], categoryId: null, tagIds: [] };
  expect(sameMoveAdditions(a, { ...a, personIds: ["2", "1"] })).toBe(true);
  expect(sameMoveAdditions(a, { ...a, personIds: ["1"] })).toBe(false);
  expect(sameMoveAdditions(a, { ...a, categoryId: "food" })).toBe(false);
});

it("requires a destination", () => {
  expect(moveExpenseSchema.safeParse({ destinationGroupId: "" }).success).toBe(false);
});
