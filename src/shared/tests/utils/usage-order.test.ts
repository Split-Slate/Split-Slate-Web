import { describe, expect, it } from "vitest";

import { countUsage, sortByName, sortByUsage } from "@/shared/utils/usage-order";

const items = ["Travel", "food", "Bills", "Drinks"].map((name) => ({
  id: name.toLowerCase(),
  name,
}));
const names = (sorted: { name: string }[]) => sorted.map((item) => item.name);

describe("usage order", () => {
  it("is alphabetical, ignoring case, before anything is used", () => {
    expect(names(sortByUsage(items, countUsage([])))).toEqual([
      "Bills",
      "Drinks",
      "food",
      "Travel",
    ]);
    expect(names(sortByName(items))).toEqual(["Bills", "Drinks", "food", "Travel"]);
  });

  it("puts the most used first, with ties and unused items alphabetical", () => {
    const counts = countUsage(["travel", "food", "travel", "drinks"]);
    expect(names(sortByUsage(items, counts))).toEqual(["Travel", "Drinks", "food", "Bills"]);
  });

  it("places a new item alphabetically among the unused items", () => {
    const counts = countUsage(["travel"]);
    const next = [...items, { id: "new", name: "Coffee" }];
    expect(names(sortByUsage(next, counts))).toEqual([
      "Travel",
      "Bills",
      "Coffee",
      "Drinks",
      "food",
    ]);
  });

  it("ignores usage of ids outside the list and leaves the source untouched", () => {
    const source = [...items];
    expect(names(sortByUsage(source, countUsage(["other-group", "other-group"])))[0]).toBe("Bills");
    expect(source).toEqual(items);
  });
});
