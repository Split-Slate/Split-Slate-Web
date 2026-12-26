import "fake-indexeddb/auto";

import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { db } from "@/shared/configs/db";
import { useStore } from "@/shared/configs/store";
import { calculateBalances } from "@/shared/utils/balances";

import type { MoveExpenseInput } from "@/features/expenses/types/expenses.types";
import type { Expense } from "@/shared/types/domain.types";

const expense: Expense = {
  expenseId: "dinner",
  groupId: "trip",
  expenseName: "Dinner",
  description: "Beach shack",
  createdBy: "a",
  categoryId: "food",
  createdAt: 10,
  when: 20,
  splitType: "equal",
  splitMeta: [],
  transactions: {
    paid: [{ memberId: "b", amount: 101 }],
    owes: [
      { memberId: "a", amount: 51 },
      { memberId: "b", amount: 50 },
    ],
  },
  tagIds: ["fun"],
  attachmentIds: ["receipt"],
};

const input = (): MoveExpenseInput => ({
  expenseId: "dinner",
  groupId: "trip",
  destinationGroupId: "goa",
  confirmedAdditions: { personIds: ["friend"], categoryId: "food", tagIds: ["fun"] },
});

const snapshot = async () => ({
  groups: await db.groups.toArray(),
  members: await db.members.toArray(),
  categories: await db.categories.toArray(),
  tags: await db.tags.toArray(),
  expenses: await db.expenses.toArray(),
  attachments: await db.attachments.count(),
  events: await db.activityEvents.toArray(),
});

const expectRejectedUnchanged = async (data: MoveExpenseInput, message: string | RegExp) => {
  const before = await snapshot();
  const state = useStore.getState();
  await expect(state.moveExpense(data)).rejects.toThrow(message);
  expect(await snapshot()).toEqual(before);
  expect(useStore.getState()).toBe(state);
};

beforeEach(async () => {
  await db.delete();
  await db.open();
  useStore.setState(useStore.getInitialState(), true);
  await db.localUser.add({ id: "self", name: "Amy", icon: "🦊" });
  await db.people.bulkAdd([
    { id: "self", name: "Amy", icon: "🦊" },
    { id: "friend", name: "Bea", icon: "🐻" },
  ]);
  await db.groups.bulkAdd([
    {
      id: "trip",
      name: "Trip",
      icon: "🏕️",
      currency: "INR",
      createdAt: 1,
      frequentPayerIds: ["b", "a"],
    },
    {
      id: "goa",
      name: "Goa",
      icon: "🏖️",
      currency: "INR",
      createdAt: 2,
      frequentPayerIds: ["x"],
    },
    {
      id: "usa",
      name: "USA",
      icon: "🗽",
      currency: "USD",
      createdAt: 3,
      frequentPayerIds: ["u"],
    },
  ]);
  await db.members.bulkAdd([
    { id: "a", personId: "self", groupId: "trip" },
    { id: "b", personId: "friend", groupId: "trip" },
    { id: "x", personId: "self", groupId: "goa" },
    { id: "u", personId: "self", groupId: "usa" },
  ]);
  await db.categories.add({
    id: "food",
    groupId: "trip",
    name: "Food",
    icon: "🍽️",
    isActive: true,
  });
  await db.tags.add({ id: "fun", groupId: "trip", name: "Fun", color: "#123456" });
  await db.expenses.add(expense);
  await db.attachments.add({
    id: "receipt",
    expenseId: "dinner",
    blob: new Blob(["receipt"]),
    mimeType: "image/png",
    createdAt: 1,
  });
  await useStore.getState().init();
});

afterEach(async () => {
  vi.restoreAllMocks();
  await db.delete();
});

it("moves the expense, adds what is missing, and updates both groups", async () => {
  const moved = await useStore.getState().moveExpense(input());
  const state = useStore.getState();
  const member = state.members.find((m) => m.groupId === "goa" && m.personId === "friend")!;
  const category = state.categories.find((c) => c.groupId === "goa")!;
  const tag = state.tags.find((t) => t.groupId === "goa")!;
  expect(category).toMatchObject({ name: "Food", icon: "🍽️", isActive: true });
  expect(tag).toMatchObject({ name: "Fun", color: "#123456" });
  expect(moved).toEqual({
    ...expense,
    groupId: "goa",
    createdBy: "x",
    categoryId: category.id,
    tagIds: [tag.id],
    transactions: {
      paid: [{ memberId: member.id, amount: 101 }],
      owes: [
        { memberId: "x", amount: 51 },
        { memberId: member.id, amount: 50 },
      ],
    },
  });
  expect(await db.expenses.toArray()).toEqual([moved]);
  expect(await db.attachments.where("expenseId").equals("dinner").count()).toBe(1);
  expect(calculateBalances(state.expenses, ["x", member.id]).get(member.id)).toBe(51);
  expect(state.groups.find((g) => g.id === "goa")?.frequentPayerIds).toEqual([member.id, "x"]);
  expect(state.groups.find((g) => g.id === "trip")?.frequentPayerIds).toEqual(["a", "b"]);
  expect(state.members.filter((m) => m.groupId === "trip")).toHaveLength(2);
  expect(state.activityEvents.map((event) => [event.groupId, event.kind, event.label])).toEqual([
    ["goa", "member", "Bea"],
    ["goa", "category", "Food"],
    ["goa", "tag", "Fun"],
    ["trip", "expense", "Dinner moved to Goa"],
    ["goa", "expense", "Dinner moved from Trip"],
  ]);

  const { init, ...memory } = state;
  await init();
  const hydrated = useStore.getState();
  for (const key of ["groups", "members", "categories", "tags", "expenses"] as const)
    expect(new Set<unknown>(hydrated[key])).toEqual(new Set<unknown>(memory[key]));
});

it("reuses matching records instead of duplicating them", async () => {
  await db.members.add({ id: "y", personId: "friend", groupId: "goa" });
  await db.categories.add({
    id: "goa-food",
    groupId: "goa",
    name: "food",
    icon: "🍕",
    isActive: false,
  });
  await db.tags.add({ id: "goa-fun", groupId: "goa", name: "FUN", color: "#654321" });
  await useStore.getState().init();
  const moved = await useStore.getState().moveExpense({
    ...input(),
    confirmedAdditions: { personIds: [], categoryId: null, tagIds: [] },
  });
  expect(moved).toMatchObject({ categoryId: "goa-food", tagIds: ["goa-fun"] });
  expect(await db.members.where("groupId").equals("goa").count()).toBe(2);
  expect(await db.categories.count()).toBe(2);
  expect(await db.tags.count()).toBe(2);
});

it("keeps source payments and lets them set the remaining balance", async () => {
  await db.settlements.add({
    id: "payment",
    kind: "payment",
    groupId: "trip",
    fromMemberId: "a",
    toMemberId: "b",
    recordedBy: "a",
    amount: 51,
    when: 1,
    createdAt: 1,
    tagIds: [],
  });
  await useStore.getState().init();
  await useStore.getState().moveExpense(input());
  expect((await db.settlements.get("payment"))?.groupId).toBe("trip");
});

it("rejects invalid destinations", async () => {
  await expectRejectedUnchanged({ ...input(), destinationGroupId: "trip" }, "different group");
  await expectRejectedUnchanged({ ...input(), destinationGroupId: "gone" }, "Group not found");
  await expectRejectedUnchanged({ ...input(), destinationGroupId: "usa" }, "same currency");
  await expectRejectedUnchanged(
    { ...input(), groupId: "goa", destinationGroupId: "trip" },
    "not found",
  );
});

it("rejects additions the user did not confirm", async () => {
  await expectRejectedUnchanged(
    { ...input(), confirmedAdditions: { personIds: [], categoryId: "food", tagIds: ["fun"] } },
    "groups changed",
  );
});

it("rejects a destination total beyond the supported range", async () => {
  await db.expenses.add({
    ...expense,
    expenseId: "huge",
    groupId: "goa",
    transactions: {
      paid: [{ memberId: "x", amount: Number.MAX_SAFE_INTEGER }],
      owes: [{ memberId: "x", amount: Number.MAX_SAFE_INTEGER }],
    },
  });
  await expectRejectedUnchanged(input(), "supported total");
});

it("rolls everything back when a late write fails", async () => {
  vi.spyOn(db.groups, "update").mockImplementationOnce(() => {
    throw new Error("Disk full");
  });
  await expectRejectedUnchanged(input(), "Disk full");
});
