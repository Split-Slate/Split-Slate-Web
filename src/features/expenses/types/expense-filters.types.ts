import type { z } from "zod";

import type { expenseFilterFieldsSchema } from "@/features/expenses/utils/expense-filters";

export type ExpenseFilterValues = z.infer<typeof expenseFilterFieldsSchema>;
export type ExcludableFilterField =
  | "categoryIds"
  | "tagIds"
  | "payerIds"
  | "memberIds"
  | "creatorIds";
export type ExpenseFilterOptionField = ExcludableFilterField | "splitTypes";
export type ExpenseFilterMode = "include" | "exclude";
