import type { ChangeEvent } from "react";
import { useId, useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";

import {
  EXCLUDED_FILTER_FIELDS,
  toggleExpenseFilterMark,
} from "@/features/expenses/utils/expense-filters";

import type {
  ExpenseFilterMode,
  ExpenseFilterOptionField,
  ExpenseFilterValues,
} from "@/features/expenses/types/expense-filters.types";

import EmojiImage from "@/shared/ui/emoji-image";
import InfoTip from "@/shared/ui/info-tip";

interface PropsType {
  name: ExpenseFilterOptionField;
  label: string;
  options: readonly { value: string; label: string; icon?: string; color?: string }[];
  help?: string;
}

const ExpenseFilterOptions = ({ name, label, options, help }: PropsType) => {
  const labelId = useId();
  const [mode, setMode] = useState<ExpenseFilterMode>("include");
  const { control, getValues, register, setValue } = useFormContext<ExpenseFilterValues>();
  const values = useWatch({ control }) as ExpenseFilterValues;
  const including = mode === "include";
  const isPersonField = name === "payerIds" || name === "memberIds" || name === "creatorIds";

  const getMark = (value: string): ExpenseFilterMode | undefined => {
    if (name === "splitTypes") return undefined;
    if (values[EXCLUDED_FILTER_FIELDS[name]].includes(value)) return "exclude";
    return values[name].includes(value) ? "include" : undefined;
  };
  const handleModeToggle = () => setMode(including ? "exclude" : "include");
  // The surrounding form's change handler writes the updated values to the URL.
  const handleMarkChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (name === "splitTypes") return;
    const excludedField = EXCLUDED_FILTER_FIELDS[name];
    const next = toggleExpenseFilterMark(getValues(), name, event.currentTarget.value, mode);
    setValue(name, next[name], { shouldDirty: true });
    setValue(excludedField, next[excludedField], { shouldDirty: true });
  };

  return (
    <div role="group" aria-labelledby={labelId} className="min-w-0">
      <div className="relative mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span id={labelId} className="text-sm font-bold">
          {label}
        </span>
        {name !== "splitTypes" && (
          <span className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`text-xs font-bold ${including ? "text-[var(--positive)]" : "text-[var(--negative)]"}`}
            >
              {including ? "Include" : "Exclude"}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={including}
              aria-label={`Include mode for ${label}`}
              onClick={handleModeToggle}
              className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${including ? "bg-[var(--positive)]" : "bg-[var(--negative)]"}`}
            >
              <span
                className={`absolute top-1 left-1 h-4 w-4 rounded-full bg-white transition-transform ${including ? "translate-x-4" : ""}`}
              />
            </button>
            {help && <InfoTip label={`About include and exclude for ${label}`}>{help}</InfoTip>}
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const mark = getMark(option.value);
          return (
            <label key={option.value} className="choice-option choice-option-compact">
              {name === "splitTypes" ? (
                <input
                  type="checkbox"
                  value={option.value}
                  {...register(name)}
                  className="choice-control"
                />
              ) : (
                <input
                  type="checkbox"
                  value={option.value}
                  checked={mark !== undefined}
                  onChange={handleMarkChange}
                  data-filter-mark={mark}
                  className="choice-control"
                />
              )}
              {(name === "categoryIds" || isPersonField) && (
                <span aria-hidden="true" className="inline-flex shrink-0">
                  <EmojiImage icon={option.icon} kind={isPersonField ? "profile" : "other"} />
                </span>
              )}
              {name === "tagIds" && option.color && (
                <span
                  aria-hidden="true"
                  className="h-3 w-3 shrink-0 rounded-full border border-[var(--line)]"
                  style={{ backgroundColor: option.color }}
                />
              )}
              {option.label}
              {mark === "exclude" && <span className="sr-only"> (excluded)</span>}
            </label>
          );
        })}
        {!options.length && <p className="text-sm text-gray-500">None available.</p>}
      </div>
    </div>
  );
};

export default ExpenseFilterOptions;
