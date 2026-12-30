interface NamedItem {
  id: string;
  name: string;
}

export type UsageCounts = ReadonlyMap<string, number>;

export const countUsage = (usedIds: Iterable<string>): UsageCounts => {
  const counts = new Map<string, number>();
  for (const id of usedIds) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
};

const compareNames = (a: NamedItem, b: NamedItem): number =>
  a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) || a.id.localeCompare(b.id);

export const sortByName = <T extends NamedItem>(items: readonly T[]): T[] =>
  [...items].sort(compareNames);

// Most used first; ties and unused items are alphabetical.
export const sortByUsage = <T extends NamedItem>(items: readonly T[], counts: UsageCounts): T[] =>
  [...items].sort(
    (a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) || compareNames(a, b),
  );
