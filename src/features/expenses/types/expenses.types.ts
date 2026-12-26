import type { z } from "zod";

import type { expenseFieldsSchema } from "@/features/expenses/utils/expense-schema";

import type {
  Category,
  Expense,
  Member,
  SplitMeta,
  Tag,
  Transaction,
} from "@/shared/types/domain.types";

export type ExpenseFormValues = z.infer<typeof expenseFieldsSchema>;

export interface SplitParticipant {
  memberId: string;
  value: string;
}

export interface CalculatedSplit {
  owes: Transaction[];
  splitMeta: SplitMeta[];
}

export interface CreateExpenseInput {
  groupId: string;
  currency: string;
  values: ExpenseFormValues;
}

export interface ExpenseMoveRecords {
  members: Member[];
  categories: Category[];
  tags: Tag[];
}

interface MoveMatch<T> {
  source: T;
  existing?: T;
}

export interface ExpenseMovePlan {
  members: MoveMatch<Member>[];
  category: MoveMatch<Category>;
  tags: MoveMatch<Tag>[];
}

// What the destination group lacks. Category and tag IDs refer to the source group's records.
export interface ExpenseMoveAdditions {
  personIds: string[];
  categoryId: string | null;
  tagIds: string[];
}

export interface MoveExpenseInput {
  expenseId: string;
  groupId: string;
  destinationGroupId: string;
  confirmedAdditions: ExpenseMoveAdditions;
}

export interface ExpensesSlice {
  addExpense: (input: CreateExpenseInput) => Promise<Expense>;
  updateExpense: (expenseId: string, input: CreateExpenseInput) => Promise<Expense>;
  updateExpenseDetails: (
    expenseId: string,
    groupId: string,
    patch: { categoryId?: string; tagIds?: string[] },
  ) => Promise<Expense>;
  moveExpense: (input: MoveExpenseInput) => Promise<Expense>;
  removeExpense: (expenseId: string, groupId: string) => Promise<void>;
  removeExpenses: (expenseIds: readonly string[], groupId: string) => Promise<void>;
}

export interface PayerMember {
  id: string;
  name: string;
  icon?: string;
}
