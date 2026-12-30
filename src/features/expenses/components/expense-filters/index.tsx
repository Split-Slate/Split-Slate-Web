import { ArrowDownUp, ListFilter, Search } from "lucide-react";
import type { CSSProperties, FormEvent } from "react";
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useFormContext, useWatch } from "react-hook-form";
import { useOutletContext, useSearchParams } from "react-router-dom";

import ActiveExpenseFilters from "@/features/expenses/components/active-expense-filters";
import ExpenseFilterOptions from "@/features/expenses/components/expense-filter-options";
import Input from "@/shared/components/form-elements/input";

import {
  countActiveExpenseFilters,
  createExpenseFilterDefaults,
  EXCLUDABLE_FILTER_FIELDS,
  EXCLUDED_FILTER_FIELDS,
  EXPENSE_SORT_SECTIONS,
  pruneUnavailableExpenseFilterOptions,
  SPLIT_FILTER_OPTIONS,
  writeExpenseFilterParams,
} from "@/features/expenses/utils/expense-filters";
import { useUsageOrder } from "@/shared/hooks/use-usage-order";
import { useViewport } from "@/shared/hooks/use-viewport";

import type { ExpenseFilterValues } from "@/features/expenses/types/expense-filters.types";
import type { GroupDetailContext } from "@/features/group-detail/types/group-detail.types";

import DialogLayout from "@/shared/ui/dialog-layout";
import Icon from "@/shared/ui/icon";
import MobileEditorDialog from "@/shared/ui/mobile-editor-dialog";
import MoneyInput from "@/shared/ui/money-input";

const FILTER_HELP = {
  categoryIds:
    "Switch on: click a category to mark it ✓ and show only its expenses. Switch off: click a category to mark it ✕ and hide its expenses. You can use both together.",
  tagIds:
    "Switch on: click a tag to mark it ✓ and show only expenses that have it. Switch off: click a tag to mark it ✕ and hide expenses that have it. You can use both together.",
  payerIds:
    "Switch on: click a person to mark them ✓ and show only expenses they paid for. Switch off: click a person to mark them ✕ and hide expenses they paid for, even partly. You can use both together.",
  memberIds:
    "Switch on: click a person to mark them ✓ and show only expenses that include them in the split. Switch off: click a person to mark them ✕ and hide expenses that include them in the split. You can use both together.",
  creatorIds:
    "Switch on: click a person to mark them ✓ and show only expenses they added. Switch off: click a person to mark them ✕ and hide expenses they added. You can use both together.",
} as const;

const getPopoverPosition = (details: HTMLDetailsElement, maxWidth: number): CSSProperties => {
  const rect = details.getBoundingClientRect();
  const verticalRect =
    window.innerWidth < 768 ? (details.closest("form")?.getBoundingClientRect() ?? rect) : rect;
  const width = Math.min(window.innerWidth * 0.85, maxWidth);
  const maxHeight = Math.min(window.innerHeight * 0.7, 560);
  const below = window.innerHeight - verticalRect.bottom - 12;
  const above = verticalRect.top - 12;
  const openBelow = below >= maxHeight || below >= above;
  return {
    position: "fixed",
    top: openBelow ? verticalRect.bottom + 4 : undefined,
    bottom: openBelow ? undefined : window.innerHeight - verticalRect.top + 4,
    right: Math.min(Math.max(8, window.innerWidth - rect.right), window.innerWidth - width - 8),
    maxHeight: Math.min(maxHeight, Math.max(0, openBelow ? below : above)),
  };
};

const ExpenseFilters = () => {
  const { isMobile } = useViewport();
  const dateFieldId = useId();
  const mobileViewportRef = useRef(isMobile);
  const formRef = useRef<HTMLFormElement>(null);
  const mobileFiltersTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileSortTriggerRef = useRef<HTMLButtonElement>(null);
  const previousMobileFiltersOpenRef = useRef(false);
  const previousMobileSortOpenRef = useRef(false);
  const filtersRef = useRef<HTMLDetailsElement>(null);
  const sortRef = useRef<HTMLDetailsElement>(null);
  const filtersPanelRef = useRef<HTMLDivElement>(null);
  const sortPanelRef = useRef<HTMLDivElement>(null);
  const [sortOpen, setSortOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [mobileSortOpen, setMobileSortOpen] = useState(false);
  const [sortPosition, setSortPosition] = useState<CSSProperties>();
  const [filtersPosition, setFiltersPosition] = useState<CSSProperties>();
  const [, setSearchParams] = useSearchParams();
  const { group, groupCategories, groupTags, groupMembers, groupExpenses, groupSettlements } =
    useOutletContext<GroupDetailContext>();
  const { control, getValues, register, reset, setValue, trigger } =
    useFormContext<ExpenseFilterValues>();
  const values = useWatch({ control }) as ExpenseFilterValues;
  const count = countActiveExpenseFilters(values);
  const members = groupMembers.map((member) => ({
    value: member.id,
    label: member.person?.name ?? "Unknown person",
    icon: member.person?.icon,
  }));
  const orderedCategories = useUsageOrder(group.id, groupCategories, () =>
    groupExpenses.map((item) => item.categoryId),
  );
  const orderedTags = useUsageOrder(group.id, groupTags, () =>
    [...groupExpenses, ...groupSettlements].flatMap((item) => item.tagIds),
  );
  const categoryOptions = orderedCategories.map((category) => ({
    value: category.id,
    label: `${category.name}${category.isActive ? "" : " (inactive)"}`,
    icon: category.icon,
  }));
  const tagOptions = orderedTags.map((tag) => ({
    value: tag.id,
    label: tag.name,
    color: tag.color,
  }));
  const categoryIds = groupCategories.map((category) => category.id);
  const tagIds = groupTags.map((tag) => tag.id);
  const memberIds = groupMembers.map((member) => member.id);

  useEffect(() => {
    if (previousMobileFiltersOpenRef.current && !mobileFiltersOpen) {
      mobileFiltersTriggerRef.current?.focus({ preventScroll: true });
    }
    previousMobileFiltersOpenRef.current = mobileFiltersOpen;
  }, [mobileFiltersOpen]);

  useEffect(() => {
    if (previousMobileSortOpenRef.current && !mobileSortOpen) {
      mobileSortTriggerRef.current?.focus({ preventScroll: true });
    }
    previousMobileSortOpenRef.current = mobileSortOpen;
  }, [mobileSortOpen]);

  useEffect(() => {
    const current = getValues();
    const next = pruneUnavailableExpenseFilterOptions(current, {
      categoryIds,
      tagIds,
      payerIds: memberIds,
      memberIds,
    });

    let pruned = false;
    for (const field of [
      ...EXCLUDABLE_FILTER_FIELDS,
      ...Object.values(EXCLUDED_FILTER_FIELDS),
      "linkedMemberIds" as const,
    ]) {
      if (current[field].length !== next[field].length) {
        setValue(field, next[field], { shouldValidate: true });
        pruned = true;
      }
    }
    if (pruned) {
      setSearchParams(writeExpenseFilterParams(next), { replace: true, preventScrollReset: true });
    }
  }, [categoryIds, getValues, memberIds, setSearchParams, setValue, tagIds]);

  useEffect(() => {
    const handleOutsideClick = (event: PointerEvent) => {
      for (const { details, panel } of [
        { details: filtersRef.current, panel: filtersPanelRef.current },
        { details: sortRef.current, panel: sortPanelRef.current },
      ]) {
        if (
          details?.open &&
          event.target instanceof Node &&
          !details.contains(event.target) &&
          !panel?.contains(event.target)
        ) {
          details.open = false;
        }
      }
    };

    document.addEventListener("pointerdown", handleOutsideClick);
    return () => document.removeEventListener("pointerdown", handleOutsideClick);
  }, []);

  useEffect(() => {
    const updatePositions = () => {
      if (sortRef.current?.open) setSortPosition(getPopoverPosition(sortRef.current, 560));
      if (filtersRef.current?.open) setFiltersPosition(getPopoverPosition(filtersRef.current, 560));
    };
    const handleResize = () => {
      const nextMobile = window.innerWidth < 768;
      if (nextMobile !== mobileViewportRef.current) {
        mobileViewportRef.current = nextMobile;
        setMobileFiltersOpen(false);
        setMobileSortOpen(false);
        setFiltersOpen(false);
        setSortOpen(false);
        if (filtersRef.current) filtersRef.current.open = false;
        if (sortRef.current) sortRef.current.open = false;
      }
      updatePositions();
    };
    window.addEventListener("resize", handleResize);
    const main = document.getElementById("main-content");
    main?.addEventListener("scroll", updatePositions, { passive: true });
    const observer = new ResizeObserver(updatePositions);
    const form = formRef.current;
    if (form) observer.observe(form);
    const groupPage = form?.closest(".group-page");
    if (groupPage) observer.observe(groupPage);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", handleResize);
      main?.removeEventListener("scroll", updatePositions);
    };
  }, []);

  useLayoutEffect(() => {
    if (sortOpen && sortRef.current) setSortPosition(getPopoverPosition(sortRef.current, 560));
    if (filtersOpen && filtersRef.current)
      setFiltersPosition(getPopoverPosition(filtersRef.current, 560));
  }, [filtersOpen, sortOpen, values]);

  const handleClear = () => {
    const next = { ...createExpenseFilterDefaults(), sort: getValues("sort") };
    reset(next);
    setSearchParams(writeExpenseFilterParams(next), { replace: true, preventScrollReset: true });
  };
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => event.preventDefault();
  const handleSortChange = () => {
    if (sortRef.current) sortRef.current.open = false;
    setMobileSortOpen(false);
  };
  const handleSortToggle = () => {
    const open = Boolean(sortRef.current?.open);
    setSortOpen(open);
    if (open && sortRef.current) setSortPosition(getPopoverPosition(sortRef.current, 560));
  };
  const handleFiltersToggle = () => {
    const open = Boolean(filtersRef.current?.open);
    setFiltersOpen(open);
    if (open && filtersRef.current) setFiltersPosition(getPopoverPosition(filtersRef.current, 560));
  };
  const handleOpenMobileFilters = () => {
    if (sortRef.current) sortRef.current.open = false;
    setMobileSortOpen(false);
    setMobileFiltersOpen(true);
  };
  const handleCloseMobileFilters = () => setMobileFiltersOpen(false);
  const handleOpenMobileSort = () => {
    setMobileFiltersOpen(false);
    setMobileSortOpen(true);
  };
  const handleCloseMobileSort = () => setMobileSortOpen(false);
  const handleChange = () => {
    setSearchParams(writeExpenseFilterParams(getValues()), {
      replace: true,
      preventScrollReset: true,
    });
    void trigger();
  };
  const handleRemoveFilter = (changes: Partial<ExpenseFilterValues>) => {
    const next = { ...getValues(), ...changes };
    for (const field of Object.keys(changes) as (keyof ExpenseFilterValues)[]) {
      setValue(field, next[field], { shouldDirty: true, shouldValidate: true });
    }
    setSearchParams(writeExpenseFilterParams(next), {
      replace: true,
      preventScrollReset: true,
    });
    void trigger();
  };

  const sortFields = (
    <fieldset onChange={handleSortChange}>
      <legend className={isMobile ? "sr-only" : "mb-3 text-sm font-bold"}>Sort expenses</legend>
      <div className="grid min-w-0 grid-cols-2 items-start gap-4">
        {EXPENSE_SORT_SECTIONS.map((section) => (
          <div
            key={section.label}
            role="group"
            aria-label={section.label}
            className={`min-w-0 ${section.label === "Group by" ? "col-span-2 border-t border-[var(--line)] pt-3" : ""}`}
          >
            <p className="mb-2 text-xs font-bold text-[var(--muted)]">{section.label}</p>
            <div className="flex flex-col gap-2">
              {section.options.map((option) => (
                <label key={option.value} className="choice-option choice-option-compact">
                  <input
                    type="radio"
                    value={option.value}
                    {...register("sort")}
                    className="choice-control"
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
    </fieldset>
  );

  const filterFields = (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="min-w-0 text-sm font-bold">
          <label htmlFor={`${dateFieldId}-dateFrom`}>From date</label>
          <Input id={`${dateFieldId}-dateFrom`} name="dateFrom" type="date" className="min-w-0" />
        </div>
        <div className="min-w-0 text-sm font-bold">
          <label htmlFor={`${dateFieldId}-dateTo`}>To date</label>
          <Input id={`${dateFieldId}-dateTo`} name="dateTo" type="date" className="min-w-0" />
        </div>
        <label className="min-w-0 text-sm font-bold">
          Minimum amount ({group.currency})<MoneyInput name="minAmount" />
        </label>
        <label className="min-w-0 text-sm font-bold">
          Maximum amount ({group.currency})<MoneyInput name="maxAmount" />
        </label>
      </div>
      {/* Remounting when the popover opens or closes returns each switch to Include. */}
      <Fragment key={String(filtersOpen)}>
        <ExpenseFilterOptions
          name="categoryIds"
          label="Categories"
          options={categoryOptions}
          help={FILTER_HELP.categoryIds}
        />
        <ExpenseFilterOptions
          name="tagIds"
          label="Tags"
          options={tagOptions}
          help={FILTER_HELP.tagIds}
        />
        <ExpenseFilterOptions
          name="payerIds"
          label="Paid by"
          options={members}
          help={FILTER_HELP.payerIds}
        />
        <ExpenseFilterOptions
          name="memberIds"
          label="Member involved"
          options={members}
          help={FILTER_HELP.memberIds}
        />
        <ExpenseFilterOptions
          name="creatorIds"
          label="Created by"
          options={members}
          help={FILTER_HELP.creatorIds}
        />
      </Fragment>
      <ExpenseFilterOptions name="splitTypes" label="Split types" options={SPLIT_FILTER_OPTIONS} />
    </>
  );

  return (
    <form
      ref={formRef}
      aria-label="Expense filters"
      noValidate
      onSubmit={handleSubmit}
      onChange={handleChange}
      className="flex flex-col gap-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative block flex-1 min-w-[160px]">
          <span className="sr-only">Search expenses</span>
          <Icon
            icon={Search}
            size={19}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
          />
          <Input name="name" type="search" placeholder="Search expenses…" className="!pl-10" />
        </label>
        {isMobile ? (
          <button
            ref={mobileSortTriggerRef}
            type="button"
            aria-haspopup="dialog"
            aria-expanded={mobileSortOpen}
            onClick={handleOpenMobileSort}
            className="btn btn-secondary min-w-0"
          >
            <Icon icon={ArrowDownUp} size={18} /> Sort
          </button>
        ) : (
          <details ref={sortRef} onToggle={handleSortToggle} className="group relative">
            <summary className="btn btn-secondary relative z-50 list-none cursor-pointer">
              <Icon icon={ArrowDownUp} size={18} /> Sort
            </summary>
            {createPortal(
              <div
                ref={sortPanelRef}
                hidden={!sortOpen}
                style={sortPosition}
                className="expense-filter-popover surface surface-pad fixed z-40 w-[min(85vw,560px)] overflow-auto"
              >
                {sortFields}
              </div>,
              document.body,
            )}
          </details>
        )}
        {isMobile ? (
          <button
            ref={mobileFiltersTriggerRef}
            type="button"
            aria-haspopup="dialog"
            aria-expanded={mobileFiltersOpen}
            onClick={handleOpenMobileFilters}
            className="btn btn-secondary min-w-0"
          >
            <Icon icon={ListFilter} size={18} /> Filters {count > 0 ? `(${count})` : ""}
          </button>
        ) : (
          <details ref={filtersRef} onToggle={handleFiltersToggle} className="group relative">
            <summary className="btn btn-secondary relative z-50 list-none cursor-pointer">
              <Icon icon={ListFilter} size={18} /> Filters {count > 0 ? `(${count})` : ""}
            </summary>
            {createPortal(
              <div
                ref={filtersPanelRef}
                hidden={!filtersOpen}
                style={filtersPosition}
                className="expense-filter-popover surface surface-pad fixed z-40 w-[min(85vw,560px)] overflow-auto flex flex-col gap-4"
              >
                {filterFields}
                {count > 0 && (
                  <button
                    type="button"
                    onClick={handleClear}
                    className="self-end text-[var(--brand-ink)]"
                  >
                    Clear all filters
                  </button>
                )}
              </div>,
              document.body,
            )}
          </details>
        )}
      </div>
      <ActiveExpenseFilters
        values={values}
        categoryOptions={categoryOptions}
        tagOptions={tagOptions}
        members={members}
        currency={group.currency}
        onRemove={handleRemoveFilter}
      />
      <div className="flex items-center justify-between gap-3 text-xs">
        <span>
          {count} active {count === 1 ? "filter" : "filters"}
        </span>
        {count > 0 && (
          <button
            type="button"
            onClick={handleClear}
            className={`text-[var(--brand-ink)] ${filtersOpen ? "md:hidden" : ""}`}
          >
            Clear all filters
          </button>
        )}
      </div>
      {isMobile &&
        mobileSortOpen &&
        createPortal(
          <MobileEditorDialog
            title="Sort expenses"
            onCancel={handleCloseMobileSort}
            className="expense-controls-dialog"
          >
            <DialogLayout
              title="Sort expenses"
              onClose={handleCloseMobileSort}
              closeLabel="Close sort"
              bodyLabel="Sort controls"
              footer={
                <button type="button" onClick={handleCloseMobileSort} className="btn btn-primary">
                  Done
                </button>
              }
            >
              {sortFields}
            </DialogLayout>
          </MobileEditorDialog>,
          document.body,
        )}
      {isMobile &&
        mobileFiltersOpen &&
        createPortal(
          <MobileEditorDialog
            title="Filters"
            onCancel={handleCloseMobileFilters}
            className="expense-controls-dialog"
          >
            <DialogLayout
              title="Filters"
              onClose={handleCloseMobileFilters}
              closeLabel="Close filters"
              bodyLabel="Filter controls"
              bodyClassName="flex flex-col gap-4"
              footer={
                <>
                  <button
                    type="button"
                    onClick={handleClear}
                    disabled={count === 0}
                    className="btn btn-secondary"
                  >
                    Clear all filters
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseMobileFilters}
                    className="btn btn-primary"
                  >
                    Done
                  </button>
                </>
              }
            >
              {filterFields}
            </DialogLayout>
          </MobileEditorDialog>,
          document.body,
        )}
    </form>
  );
};

export default ExpenseFilters;
