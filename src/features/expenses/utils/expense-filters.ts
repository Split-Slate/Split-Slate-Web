import { z } from "zod";

import { parseMoney } from "@/shared/utils/money";

import type {
  ExcludableFilterField,
  ExpenseFilterMode,
  ExpenseFilterValues,
} from "@/features/expenses/types/expense-filters.types";
import type { Category, Expense, Tag } from "@/shared/types/domain.types";

export const SPLIT_FILTER_OPTIONS = [
  { value: "equal", label: "Equal" },
  { value: "amount", label: "Amount" },
  { value: "shares", label: "Shares" },
  { value: "percentage", label: "Percentage" },
  { value: "adjustment", label: "Adjustment" },
] as const;

export const EXPENSE_SORT_SECTIONS = [
  {
    label: "Expense date",
    options: [
      { value: "newest", label: "Newest first" },
      { value: "oldest", label: "Oldest first" },
    ],
  },
  {
    label: "Added date",
    options: [
      { value: "added-newest", label: "Newest first" },
      { value: "added-oldest", label: "Oldest first" },
    ],
  },
  {
    label: "Price",
    options: [
      { value: "highest", label: "High to low" },
      { value: "lowest", label: "Low to high" },
    ],
  },
  {
    label: "Name",
    options: [
      { value: "name-asc", label: "A–Z" },
      { value: "name-desc", label: "Z–A" },
    ],
  },
  {
    label: "Group by",
    options: [
      { value: "category", label: "Same category" },
      { value: "tags", label: "Same tags" },
    ],
  },
] as const;

const expenseSortSchema = z.enum([
  "newest",
  "oldest",
  "added-newest",
  "added-oldest",
  "highest",
  "lowest",
  "name-asc",
  "name-desc",
  "category",
  "tags",
]);

export const expenseFilterFieldsSchema = z.object({
  name: z.string(),
  dateFrom: z.string(),
  dateTo: z.string(),
  categoryIds: z.array(z.string()),
  tagIds: z.array(z.string()),
  payerIds: z.array(z.string()),
  memberIds: z.array(z.string()),
  creatorIds: z.array(z.string()),
  excludedCategoryIds: z.array(z.string()),
  excludedTagIds: z.array(z.string()),
  excludedPayerIds: z.array(z.string()),
  excludedMemberIds: z.array(z.string()),
  excludedCreatorIds: z.array(z.string()),
  linkedMemberIds: z.array(z.string()),
  splitTypes: z.array(z.enum(["equal", "amount", "shares", "percentage", "adjustment"])),
  minAmount: z.string(),
  maxAmount: z.string(),
  sort: expenseSortSchema,
});

export const createExpenseFilterDefaults = (): ExpenseFilterValues => ({
  name: "",
  dateFrom: "",
  dateTo: "",
  categoryIds: [],
  tagIds: [],
  payerIds: [],
  memberIds: [],
  creatorIds: [],
  excludedCategoryIds: [],
  excludedTagIds: [],
  excludedPayerIds: [],
  excludedMemberIds: [],
  excludedCreatorIds: [],
  linkedMemberIds: [],
  splitTypes: [],
  minAmount: "",
  maxAmount: "",
  sort: "newest",
});

export const EXCLUDABLE_FILTER_FIELDS = [
  "categoryIds",
  "tagIds",
  "payerIds",
  "memberIds",
  "creatorIds",
] as const;
export const EXCLUDED_FILTER_FIELDS = {
  categoryIds: "excludedCategoryIds",
  tagIds: "excludedTagIds",
  payerIds: "excludedPayerIds",
  memberIds: "excludedMemberIds",
  creatorIds: "excludedCreatorIds",
} as const satisfies Record<ExcludableFilterField, keyof ExpenseFilterValues>;

const OPTION_FIELDS = [
  ...EXCLUDABLE_FILTER_FIELDS,
  "excludedCategoryIds",
  "excludedTagIds",
  "excludedPayerIds",
  "excludedMemberIds",
  "excludedCreatorIds",
  "linkedMemberIds",
  "splitTypes",
] as const;
const TEXT_FIELDS = ["name", "dateFrom", "dateTo", "minAmount", "maxAmount"] as const;

export const readExpenseFilterParams = (params: URLSearchParams): ExpenseFilterValues => {
  const values = createExpenseFilterDefaults();
  const sort = expenseSortSchema.safeParse(params.get("sort"));
  if (sort.success) values.sort = sort.data;
  for (const field of TEXT_FIELDS) values[field] = params.get(field) ?? "";
  for (const field of OPTION_FIELDS) {
    const selected = [...new Set(params.getAll(field).filter(Boolean))];
    if (field === "splitTypes") {
      values.splitTypes = selected.filter(
        (value): value is ExpenseFilterValues["splitTypes"][number] =>
          SPLIT_FILTER_OPTIONS.some((option) => option.value === value),
      );
    } else {
      values[field] = selected;
    }
  }
  // An edited link can name an option on both sides; hiding wins, as it does when matching.
  for (const field of EXCLUDABLE_FILTER_FIELDS) {
    const excluded = values[EXCLUDED_FILTER_FIELDS[field]];
    values[field] = values[field].filter((id) => !excluded.includes(id));
  }
  return values;
};

// Repeating a mark clears it; using the other mode switches it.
export const toggleExpenseFilterMark = (
  values: ExpenseFilterValues,
  field: ExcludableFilterField,
  id: string,
  mode: ExpenseFilterMode,
): ExpenseFilterValues => {
  const excludedField = EXCLUDED_FILTER_FIELDS[field];
  const target = mode === "include" ? field : excludedField;
  const wasMarked = values[target].includes(id);
  const next = {
    ...values,
    [field]: values[field].filter((item) => item !== id),
    [excludedField]: values[excludedField].filter((item) => item !== id),
  };
  return wasMarked ? next : { ...next, [target]: [...next[target], id] };
};

export const writeExpenseFilterParams = (values: ExpenseFilterValues): URLSearchParams => {
  const params = new URLSearchParams();
  if (values.sort !== "newest") params.set("sort", values.sort);
  for (const field of TEXT_FIELDS) {
    if (values[field]) params.set(field, values[field]);
  }
  for (const field of OPTION_FIELDS) {
    for (const value of values[field]) params.append(field, value);
  }
  return params;
};

const isCalendarDate = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return (
    year > 0 &&
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

export const createExpenseFilterSchema = (currency: string) =>
  expenseFilterFieldsSchema.superRefine((values, context) => {
    for (const field of ["dateFrom", "dateTo"] as const) {
      if (values[field] && !isCalendarDate(values[field])) {
        context.addIssue({ code: "custom", path: [field], message: "Enter a valid calendar date" });
      }
    }
    if (
      isCalendarDate(values.dateFrom) &&
      isCalendarDate(values.dateTo) &&
      values.dateFrom > values.dateTo
    ) {
      context.addIssue({
        code: "custom",
        path: ["dateTo"],
        message: "End date must be on or after start date",
      });
    }
    const amounts: Partial<Record<"minAmount" | "maxAmount", number>> = {};
    for (const field of ["minAmount", "maxAmount"] as const) {
      if (!values[field].trim()) continue;
      try {
        amounts[field] = parseMoney(values[field], currency);
      } catch (error) {
        context.addIssue({
          code: "custom",
          path: [field],
          message: error instanceof Error ? error.message : "Enter a valid amount",
        });
      }
    }
    if (
      amounts.minAmount !== undefined &&
      amounts.maxAmount !== undefined &&
      amounts.minAmount > amounts.maxAmount
    ) {
      context.addIssue({
        code: "custom",
        path: ["maxAmount"],
        message: "Maximum must be at least the minimum",
      });
    }
  });

export const countActiveExpenseFilters = (values: ExpenseFilterValues): number =>
  [
    values.name.trim(),
    values.dateFrom || values.dateTo,
    ...EXCLUDABLE_FILTER_FIELDS.map(
      (field) => values[field].length || values[EXCLUDED_FILTER_FIELDS[field]].length,
    ),
    values.linkedMemberIds.length,
    values.splitTypes.length,
    values.minAmount.trim() || values.maxAmount.trim(),
  ].filter(Boolean).length;

type AvailableExpenseFilterOptions = Pick<
  ExpenseFilterValues,
  "categoryIds" | "tagIds" | "payerIds" | "memberIds"
>;

export const pruneUnavailableExpenseFilterOptions = (
  values: ExpenseFilterValues,
  available: AvailableExpenseFilterOptions,
): ExpenseFilterValues => {
  const categoryIds = new Set(available.categoryIds);
  const tagIds = new Set(available.tagIds);
  const payerIds = new Set(available.payerIds);
  const memberIds = new Set(available.memberIds);

  return {
    ...values,
    categoryIds: values.categoryIds.filter((id) => categoryIds.has(id)),
    tagIds: values.tagIds.filter((id) => tagIds.has(id)),
    payerIds: values.payerIds.filter((id) => payerIds.has(id)),
    memberIds: values.memberIds.filter((id) => memberIds.has(id)),
    creatorIds: values.creatorIds.filter((id) => memberIds.has(id)),
    excludedCategoryIds: values.excludedCategoryIds.filter((id) => categoryIds.has(id)),
    excludedTagIds: values.excludedTagIds.filter((id) => tagIds.has(id)),
    excludedPayerIds: values.excludedPayerIds.filter((id) => payerIds.has(id)),
    excludedMemberIds: values.excludedMemberIds.filter((id) => memberIds.has(id)),
    excludedCreatorIds: values.excludedCreatorIds.filter((id) => memberIds.has(id)),
    linkedMemberIds: values.linkedMemberIds.filter((id) => memberIds.has(id)),
  };
};

// Call with schema-validated values. Calendar strings compare local days without assuming
// that every day is 24 hours or parsing a date-only input as UTC.
export const filterExpenses = (
  expenses: Expense[],
  values: ExpenseFilterValues,
  currency: string,
): Expense[] => {
  const name = values.name.trim().toLowerCase();
  const minimum = values.minAmount.trim() ? parseMoney(values.minAmount, currency) : undefined;
  const maximum = values.maxAmount.trim() ? parseMoney(values.maxAmount, currency) : undefined;
  return expenses.filter((expense) => {
    const date = new Date(expense.when);
    const day = `${String(date.getFullYear()).padStart(4, "0")}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const total = expense.transactions.paid.reduce((sum, row) => sum + row.amount, 0);
    return (
      expense.expenseName.toLowerCase().includes(name) &&
      (!values.dateFrom || day >= values.dateFrom) &&
      (!values.dateTo || day <= values.dateTo) &&
      (!values.categoryIds.length || values.categoryIds.includes(expense.categoryId)) &&
      (!values.tagIds.length || expense.tagIds.some((id) => values.tagIds.includes(id))) &&
      (!values.payerIds.length ||
        expense.transactions.paid.some((row) => values.payerIds.includes(row.memberId))) &&
      (!values.memberIds.length ||
        expense.transactions.owes.some((row) => values.memberIds.includes(row.memberId))) &&
      (!values.creatorIds.length || values.creatorIds.includes(expense.createdBy)) &&
      // Removal links need every expense that references a member, whatever their role.
      (!values.linkedMemberIds.length ||
        values.linkedMemberIds.includes(expense.createdBy) ||
        [...expense.transactions.paid, ...expense.transactions.owes].some((row) =>
          values.linkedMemberIds.includes(row.memberId),
        )) &&
      !values.excludedCategoryIds.includes(expense.categoryId) &&
      !expense.tagIds.some((id) => values.excludedTagIds.includes(id)) &&
      !expense.transactions.paid.some((row) => values.excludedPayerIds.includes(row.memberId)) &&
      !expense.transactions.owes.some((row) => values.excludedMemberIds.includes(row.memberId)) &&
      !values.excludedCreatorIds.includes(expense.createdBy) &&
      (!values.splitTypes.length || values.splitTypes.includes(expense.splitType)) &&
      (minimum === undefined || total >= minimum) &&
      (maximum === undefined || total <= maximum)
    );
  });
};

export const sortExpenses = (
  expenses: Expense[],
  sort: ExpenseFilterValues["sort"],
  categories: Category[] = [],
  tags: Tag[] = [],
): Expense[] => {
  const totalPaid = (expense: Expense) =>
    expense.transactions.paid.reduce((total, row) => total + row.amount, 0);
  const compareNames = (a: string, b: string) =>
    a.localeCompare(b, undefined, { sensitivity: "base" });
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
  const tagNames = new Map(tags.map((tag) => [tag.id, tag.name]));
  const tagGroups =
    sort === "tags"
      ? new Map(
          expenses.map((expense) => [
            expense.expenseId,
            expense.tagIds
              .map((id) => ({ id, name: tagNames.get(id) ?? id }))
              .sort((a, b) => compareNames(a.name, b.name) || a.id.localeCompare(b.id)),
          ]),
        )
      : new Map<string, { id: string; name: string }[]>();

  const compareCategories = (a: Expense, b: Expense) => {
    const aName = categoryNames.get(a.categoryId);
    const bName = categoryNames.get(b.categoryId);
    if (!aName || !bName) return aName ? -1 : bName ? 1 : a.categoryId.localeCompare(b.categoryId);
    return compareNames(aName, bName) || a.categoryId.localeCompare(b.categoryId);
  };

  const compareTagGroups = (a: Expense, b: Expense) => {
    const aTags = tagGroups.get(a.expenseId) ?? [];
    const bTags = tagGroups.get(b.expenseId) ?? [];
    if (!aTags.length || !bTags.length) return aTags.length ? -1 : bTags.length ? 1 : 0;
    for (let i = 0; i < Math.min(aTags.length, bTags.length); i++) {
      const difference =
        compareNames(aTags[i].name, bTags[i].name) || aTags[i].id.localeCompare(bTags[i].id);
      if (difference) return difference;
    }
    return aTags.length - bTags.length;
  };

  return [...expenses].sort((a, b) => {
    if (sort === "added-newest" || sort === "added-oldest") {
      const difference =
        sort === "added-oldest" ? a.createdAt - b.createdAt : b.createdAt - a.createdAt;
      return difference || b.when - a.when || a.expenseId.localeCompare(b.expenseId);
    }
    const difference =
      sort === "oldest"
        ? a.when - b.when
        : sort === "highest"
          ? totalPaid(b) - totalPaid(a)
          : sort === "lowest"
            ? totalPaid(a) - totalPaid(b)
            : sort === "name-asc"
              ? compareNames(a.expenseName, b.expenseName)
              : sort === "name-desc"
                ? compareNames(b.expenseName, a.expenseName)
                : sort === "category"
                  ? compareCategories(a, b)
                  : sort === "tags"
                    ? compareTagGroups(a, b)
                    : b.when - a.when;
    return difference || b.when - a.when || a.expenseId.localeCompare(b.expenseId);
  });
};
