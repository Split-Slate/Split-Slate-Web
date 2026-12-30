import { useState } from "react";

import { countUsage, sortByUsage } from "@/shared/utils/usage-order";

// Counts are taken once per opened screen and group, so options do not move while being chosen.
// Items created meanwhile have no count and join the alphabetical unused items.
export const useUsageOrder = <T extends { id: string; name: string }>(
  groupId: string,
  items: readonly T[],
  getUsedIds: () => string[],
): T[] => {
  const [usage, setUsage] = useState(() => ({ groupId, counts: countUsage(getUsedIds()) }));
  let current = usage;
  if (usage.groupId !== groupId) {
    current = { groupId, counts: countUsage(getUsedIds()) };
    setUsage(current);
  }
  return sortByUsage(items, current.counts);
};
