import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, FolderInput, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";

import {
  expenseMoveAdditions,
  moveExpenseSchema,
  type MoveExpenseValues,
  planExpenseMove,
} from "@/features/expenses/utils/move-expense";
import { useStore } from "@/shared/configs/store";
import { formatCurrency } from "@/shared/utils/currency";
import { sortGroupsByRecentExpense } from "@/shared/utils/group-order";

import type { ExpenseMovePlan } from "@/features/expenses/types/expenses.types";
import type { Expense, Group } from "@/shared/types/domain.types";

import DialogLayout from "@/shared/ui/dialog-layout";
import EmojiImage from "@/shared/ui/emoji-image";
import Icon from "@/shared/ui/icon";
import MobileEditorDialog from "@/shared/ui/mobile-editor-dialog";

const CONFIRM_SECONDS = 5;

interface PropsType {
  expense: Expense;
  group: Group;
  onCancel: () => void;
  onMoved: (destinationGroupId: string) => void;
}

interface MoveReview {
  destination: Group;
  plan: ExpenseMovePlan;
}

interface AdditionRow {
  label: string;
  items: { id: string; name: string; marker: ReactNode }[];
}

const MoveExpenseDialog = ({ expense, group, onCancel, onMoved }: PropsType) => {
  const { groups, expenses, members, people, categories, tags, settlements, moveExpense } =
    useStore();
  const otherGroups = sortGroupsByRecentExpense(
    groups.filter((item) => item.id !== group.id),
    expenses,
  );
  const available = otherGroups.filter((item) => item.currency === group.currency);
  const destinations = [
    ...available,
    ...otherGroups.filter((item) => item.currency !== group.currency),
  ];
  // The reviewed plan is frozen so the list cannot change under the reader.
  const [review, setReview] = useState<MoveReview | null>(null);
  const [remaining, setRemaining] = useState(CONFIRM_SECONDS);
  const [moving, setMoving] = useState(false);
  const [error, setError] = useState("");
  const movingRef = useRef(false);
  const reviewRef = useRef<HTMLDivElement>(null);
  const { register, handleSubmit, formState } = useForm<MoveExpenseValues>({
    resolver: zodResolver(moveExpenseSchema),
    defaultValues: { destinationGroupId: available.length === 1 ? available[0].id : "" },
  });

  useEffect(() => {
    if (!review) return;
    reviewRef.current?.focus({ preventScroll: true });
    const interval = window.setInterval(() => {
      setRemaining((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [review]);

  const handleReview = handleSubmit(({ destinationGroupId }) => {
    const destination = available.find((item) => item.id === destinationGroupId);
    if (!destination) return;
    setError("");
    try {
      const plan = planExpenseMove(expense, destination.id, { members, categories, tags });
      setRemaining(CONFIRM_SECONDS);
      setReview({ destination, plan });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not prepare this move");
    }
  });
  const handleBack = () => {
    setReview(null);
    setError("");
  };
  const handleMove = async () => {
    if (!review || remaining > 0 || movingRef.current) return;
    movingRef.current = true;
    setMoving(true);
    setError("");
    try {
      await moveExpense({
        expenseId: expense.expenseId,
        groupId: group.id,
        destinationGroupId: review.destination.id,
        confirmedAdditions: expenseMoveAdditions(review.plan),
      });
      onMoved(review.destination.id);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not move this expense");
      setMoving(false);
    } finally {
      movingRef.current = false;
    }
  };

  const amount = expense.transactions.paid.reduce((sum, row) => sum + row.amount, 0);
  const expenseSummary = (
    <p className="break-words text-lg font-extrabold">
      {expense.expenseName} ·{" "}
      <span className="money">{formatCurrency(amount, group.currency)}</span>
    </p>
  );
  const errorMessage = error && (
    <p role="alert" className="text-sm money-negative">
      {error}
    </p>
  );

  if (!review)
    return (
      <MobileEditorDialog title="Move to another group" onCancel={onCancel}>
        <form onSubmit={handleReview} noValidate className="dialog-form">
          <DialogLayout
            title="Move to another group"
            onClose={onCancel}
            icon={<Icon icon={FolderInput} size={24} className="text-[var(--brand-ink)]" />}
            bodyClassName="flex flex-col gap-4"
            footer={
              <>
                <button type="button" onClick={onCancel} className="btn btn-secondary">
                  Cancel
                </button>
                {available.length > 0 && (
                  <button type="submit" className="btn btn-primary">
                    Next
                  </button>
                )}
              </>
            }
          >
            {expenseSummary}
            {destinations.length > 0 && (
              <fieldset className="flex min-w-0 flex-col gap-2">
                <legend className="field-label">Choose a group</legend>
                {destinations.map((item) => (
                  <label key={item.id} className="choice-option text-sm">
                    <input
                      type="radio"
                      value={item.id}
                      disabled={item.currency !== group.currency}
                      {...register("destinationGroupId")}
                      className="choice-control"
                    />
                    <EmojiImage icon={item.icon} />
                    <span className="min-w-0">
                      <span className="block break-words font-bold">{item.name}</span>
                      {item.currency !== group.currency && (
                        <span className="soft-caption block">
                          Uses {item.currency}, not {group.currency}
                        </span>
                      )}
                    </span>
                  </label>
                ))}
              </fieldset>
            )}
            {!available.length && (
              <p className="text-sm">
                You need another {group.currency} group first.{" "}
                <Link to="/groups/new" className="font-bold text-[var(--brand-ink)] underline">
                  Create one
                </Link>
              </p>
            )}
            {formState.errors.destinationGroupId && (
              <p role="alert" className="text-sm money-negative">
                {formState.errors.destinationGroupId.message}
              </p>
            )}
            {errorMessage}
          </DialogLayout>
        </form>
      </MobileEditorDialog>
    );

  const { destination, plan } = review;
  const newPeople = plan.members.filter((item) => !item.existing);
  const newTags = plan.tags.filter((item) => !item.existing);
  const additions: AdditionRow[] = [
    {
      label: newPeople.length === 1 ? "Person" : "People",
      items: newPeople.map(({ source }) => {
        const person = people.find((item) => item.id === source.personId);
        return {
          id: source.id,
          name: person?.name ?? "Member",
          marker: <EmojiImage icon={person?.icon} kind="profile" />,
        };
      }),
    },
    {
      label: "Category",
      items: plan.category.existing
        ? []
        : [
            {
              id: plan.category.source.id,
              name: plan.category.source.name,
              marker: <EmojiImage icon={plan.category.source.icon} />,
            },
          ],
    },
    {
      label: newTags.length === 1 ? "Tag" : "Tags",
      items: newTags.map(({ source }) => ({
        id: source.id,
        name: source.name,
        marker: <span className="h-2 w-2 rounded-full" style={{ backgroundColor: source.color }} />,
      })),
    },
  ].filter((row) => row.items.length > 0);
  const hasPayments = settlements.some((item) => item.groupId === group.id);

  return (
    <MobileEditorDialog title="Confirm move" onCancel={onCancel} busy={moving}>
      <DialogLayout
        title={`Move to ${destination.name}?`}
        onClose={onCancel}
        closeDisabled={moving}
        icon={<EmojiImage icon={destination.icon} className="text-2xl" />}
        footer={
          <>
            <button
              type="button"
              disabled={moving}
              onClick={handleBack}
              className="btn btn-secondary"
            >
              Back
            </button>
            <button
              type="button"
              disabled={remaining > 0 || moving}
              onClick={() => void handleMove()}
              className="btn btn-primary tabular min-w-32"
            >
              {moving ? "Moving…" : remaining > 0 ? `OK (${remaining})` : "OK, move"}
            </button>
          </>
        }
      >
        <div ref={reviewRef} tabIndex={-1} className="flex flex-col gap-4 outline-none">
          <div>
            {expenseSummary}
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-[var(--muted)]">
              {group.name} <Icon icon={ArrowRight} size={14} />
              <span className="sr-only">to</span>
              <strong className="text-[var(--ink)]">{destination.name}</strong>
            </p>
          </div>
          {additions.length > 0 ? (
            <section
              aria-label={`Added to ${destination.name}`}
              className="flex flex-col gap-3 rounded-2xl border border-[var(--brand)] bg-[var(--brand-soft)] p-4"
            >
              <p className="text-base font-extrabold text-[var(--brand-ink)]">
                Missing in {destination.name}. We’ll add:
              </p>
              <dl className="flex flex-col gap-3">
                {additions.map((row) => (
                  <div key={row.label}>
                    <dt className="eyebrow">{row.label}</dt>
                    <dd className="mt-1 flex flex-wrap gap-2">
                      {row.items.map((item) => (
                        <span key={item.id} className="chip min-w-0 !text-sm !font-bold">
                          <Icon icon={Plus} size={14} className="text-[var(--brand-ink)]" />
                          {item.marker}
                          <span className="min-w-0 break-words">{item.name}</span>
                        </span>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : (
            <p className="text-sm font-bold">Nothing new gets added there.</p>
          )}
          <p className="text-sm">
            <strong>Both groups’ balances change.</strong>
            {hasPayments && ` Payments stay in ${group.name}.`}
          </p>
          <p role="status" className="sr-only">
            {remaining > 0 ? `OK unlocks in ${CONFIRM_SECONDS} seconds.` : "OK is ready."}
          </p>
          {errorMessage}
        </div>
      </DialogLayout>
    </MobileEditorDialog>
  );
};

export default MoveExpenseDialog;
