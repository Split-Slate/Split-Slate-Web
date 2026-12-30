import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import type { KeyboardEvent, MouseEvent, ReactNode, ToggleEvent } from "react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import {
  getCalendarWeeks,
  getCalendarYears,
  parseCalendarDate,
  shiftCalendarDays,
  shiftCalendarMonths,
  YEARS_PER_PAGE,
} from "@/shared/utils/calendar";
import { localDateTime } from "@/shared/utils/date-time";

import Icon from "@/shared/ui/icon";

interface PropsType {
  // The native date input. It stays in place for typing, validation, and accessibility.
  children: ReactNode;
  value: string;
  disabled?: boolean;
}

type CalendarView = "days" | "months" | "years";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const MONTHS_PER_STEP = { days: 1, months: 12, years: 12 * YEARS_PER_PAGE };
const STEP_LABELS = { days: "month", months: "year", years: "12 years" };
const POPOVER_GAP = 6;
const VIEWPORT_MARGIN = 8;

const getToday = () => localDateTime(Date.now()).slice(0, 10);

const isDateInput = (target: EventTarget): boolean =>
  target instanceof HTMLInputElement && target.type === "date";

// Send the choice through the native input so it follows the same path as typing, including
// change handlers on enclosing forms. The prototype setter lets React notice the new value.
const changeInputValue = (input: HTMLInputElement, value: string) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
};

const positionPopover = (anchor: HTMLElement, popover: HTMLElement) => {
  const rect = anchor.getBoundingClientRect();
  const { offsetHeight: height, offsetWidth: width } = popover;
  const below = rect.bottom + POPOVER_GAP;
  const above = rect.top - POPOVER_GAP - height;
  const lastTop = Math.max(VIEWPORT_MARGIN, window.innerHeight - height - VIEWPORT_MARGIN);
  const lastLeft = Math.max(VIEWPORT_MARGIN, window.innerWidth - width - VIEWPORT_MARGIN);
  const top = below > lastTop && above >= VIEWPORT_MARGIN ? above : below;
  popover.style.top = `${Math.min(Math.max(VIEWPORT_MARGIN, top), lastTop)}px`;
  popover.style.left = `${Math.min(Math.max(VIEWPORT_MARGIN, rect.left), lastLeft)}px`;
};

const DatePicker = ({ children, value, disabled = false }: PropsType) => {
  const popoverId = useId();
  const anchorRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const moveFocusRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<CalendarView>("days");
  const [today, setToday] = useState(getToday);
  const [cursor, setCursor] = useState(today);
  const { year, month } = parseCalendarDate(cursor)!;
  const selected = parseCalendarDate(value);

  const focusCursor = () => {
    popoverRef.current
      ?.querySelector<HTMLElement>("[data-cursor='true']")
      ?.focus({ preventScroll: true });
  };

  useLayoutEffect(() => {
    if (!moveFocusRef.current) return;
    moveFocusRef.current = false;
    focusCursor();
  }, [cursor, view]);

  useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      if (anchorRef.current && popoverRef.current)
        positionPopover(anchorRef.current, popoverRef.current);
    };
    window.addEventListener("resize", updatePosition);
    document.addEventListener("scroll", updatePosition, { capture: true, passive: true });
    return () => {
      window.removeEventListener("resize", updatePosition);
      document.removeEventListener("scroll", updatePosition, { capture: true });
    };
  }, [open]);

  const handleBeforeToggle = (event: ToggleEvent<HTMLDivElement>) => {
    event.stopPropagation();
    if (event.newState !== "open") return;
    const currentDay = getToday();
    setToday(currentDay);
    setCursor(selected ? value : currentDay);
    setView("days");
    setOpen(true);
  };
  const handleToggle = (event: ToggleEvent<HTMLDivElement>) => {
    // React bubbles toggle events, so an enclosing details element would otherwise react to them.
    event.stopPropagation();
    const popover = event.currentTarget;
    if (event.newState === "open" && anchorRef.current) {
      positionPopover(anchorRef.current, popover);
      popover.style.visibility = "visible";
      focusCursor();
    } else {
      popover.style.visibility = "";
      setOpen(false);
    }
  };
  const handleInputClick = (event: MouseEvent<HTMLDivElement>) => {
    // Some browsers open their own calendar when the field itself is clicked.
    if (isDateInput(event.target)) event.preventDefault();
  };
  const handleInputKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!isDateInput(event.target)) return;
    const opensCalendar =
      event.key === " " || event.key === "F4" || (event.altKey && event.key === "ArrowDown");
    if (!opensCalendar) return;
    event.preventDefault();
    const popover = popoverRef.current;
    if (!disabled && popover && !popover.matches(":popover-open")) popover.showPopover();
  };
  const selectDate = (date: string) => {
    const input = anchorRef.current?.querySelector<HTMLInputElement>("input[type='date']");
    if (input) changeInputValue(input, date);
    popoverRef.current?.hidePopover();
  };
  const moveCursor = (date: string) => {
    moveFocusRef.current = date !== cursor;
    setCursor(date);
  };
  const changeView = (next: CalendarView, date = cursor) => {
    moveFocusRef.current = true;
    setCursor(date);
    setView(next);
  };
  const handleTitleClick = () => changeView(view === "days" ? "months" : "years");
  const handlePrevious = () => setCursor(shiftCalendarMonths(cursor, -MONTHS_PER_STEP[view]));
  const handleNext = () => setCursor(shiftCalendarMonths(cursor, MONTHS_PER_STEP[view]));
  const handlePopoverKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // The browser closes the popover; page-level Escape shortcuts must not also run.
    if (event.key === "Escape") event.stopPropagation();
  };
  const handleGridKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const columns = view === "days" ? 7 : 3;
    const move = (amount: number) =>
      view === "days"
        ? shiftCalendarDays(cursor, amount)
        : shiftCalendarMonths(cursor, view === "months" ? amount : amount * 12);
    const page = MONTHS_PER_STEP[view] * (event.shiftKey && view === "days" ? 12 : 1);
    const weekday = new Date(`${cursor}T00:00:00Z`).getUTCDay();
    const position =
      view === "days" ? weekday : view === "months" ? month % columns : (year - 1) % columns;
    const targets: Record<string, () => string> = {
      ArrowLeft: () => move(-1),
      ArrowRight: () => move(1),
      ArrowUp: () => move(-columns),
      ArrowDown: () => move(columns),
      Home: () => move(-position),
      End: () => move(columns - 1 - position),
      PageUp: () => shiftCalendarMonths(cursor, -page),
      PageDown: () => shiftCalendarMonths(cursor, page),
    };
    const getTarget = targets[event.key];
    if (!getTarget) return;
    event.preventDefault();
    moveCursor(getTarget());
  };

  const years = getCalendarYears(year);
  const title =
    view === "days"
      ? `${MONTH_NAMES[month]} ${year}`
      : view === "months"
        ? String(year)
        : `${years[0]} – ${years.at(-1)}`;

  const dayGrid = (
    <table role="grid" aria-label={title} className="calendar-days">
      <thead>
        <tr>
          {WEEKDAYS.map((weekday) => (
            <th key={weekday} scope="col" abbr={weekday}>
              {weekday.slice(0, 2)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {getCalendarWeeks(year, month).map((week, index) => (
          <tr key={index}>
            {week.map((date, weekday) => {
              const day = date ? parseCalendarDate(date) : null;
              if (!date || !day) return <td key={weekday} />;
              return (
                <td key={weekday} aria-selected={date === value}>
                  <button
                    type="button"
                    tabIndex={date === cursor ? 0 : -1}
                    data-cursor={date === cursor}
                    data-selected={date === value}
                    data-outside={day.month !== month}
                    aria-current={date === today ? "date" : undefined}
                    aria-label={`${WEEKDAYS[weekday]}, ${day.day} ${MONTH_NAMES[day.month]} ${day.year}`}
                    onClick={() => selectDate(date)}
                    className="calendar-cell"
                  >
                    {day.day}
                  </button>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
  const monthGrid = (
    <div role="group" aria-label={`Months in ${year}`} className="calendar-choices">
      {MONTH_NAMES.map((name, index) => (
        <button
          key={name}
          type="button"
          tabIndex={index === month ? 0 : -1}
          data-cursor={index === month}
          data-selected={selected?.year === year && selected.month === index}
          aria-label={`${name} ${year}`}
          onClick={() => changeView("days", shiftCalendarMonths(cursor, index - month))}
          className="calendar-cell"
        >
          {name.slice(0, 3)}
        </button>
      ))}
    </div>
  );
  const yearGrid = (
    <div role="group" aria-label={`Years ${title}`} className="calendar-choices">
      {years.map((option) => (
        <button
          key={option}
          type="button"
          tabIndex={option === year ? 0 : -1}
          data-cursor={option === year}
          data-selected={selected?.year === option}
          onClick={() => changeView("months", shiftCalendarMonths(cursor, (option - year) * 12))}
          className="calendar-cell"
        >
          {option}
        </button>
      ))}
    </div>
  );

  return (
    <div
      ref={anchorRef}
      onClickCapture={handleInputClick}
      onKeyDownCapture={handleInputKeyDown}
      className="date-picker"
    >
      {children}
      <button
        type="button"
        popoverTarget={popoverId}
        disabled={disabled}
        aria-label="Open calendar"
        aria-haspopup="dialog"
        aria-expanded={open}
        className="date-picker-trigger"
      >
        <Icon icon={CalendarDays} size={18} />
      </button>
      <div
        ref={popoverRef}
        id={popoverId}
        popover="auto"
        role="dialog"
        aria-label="Choose a date"
        onBeforeToggle={handleBeforeToggle}
        onToggle={handleToggle}
        onKeyDown={handlePopoverKeyDown}
        className="calendar-popover"
      >
        {open && (
          <>
            <div className="calendar-header">
              <button
                type="button"
                aria-label={`Previous ${STEP_LABELS[view]}`}
                onClick={handlePrevious}
                className="calendar-step"
              >
                <Icon icon={ChevronLeft} size={18} />
              </button>
              {view === "years" ? (
                <span aria-live="polite" className="calendar-title">
                  {title}
                </span>
              ) : (
                <button
                  type="button"
                  aria-live="polite"
                  title={view === "days" ? "Choose month and year" : "Choose year"}
                  onClick={handleTitleClick}
                  className="calendar-title"
                >
                  {title}
                </button>
              )}
              <button
                type="button"
                aria-label={`Next ${STEP_LABELS[view]}`}
                onClick={handleNext}
                className="calendar-step"
              >
                <Icon icon={ChevronRight} size={18} />
              </button>
            </div>
            <div onKeyDown={handleGridKeyDown} className="calendar-body">
              {view === "days" ? dayGrid : view === "months" ? monthGrid : yearGrid}
            </div>
            <div className="calendar-footer">
              <button type="button" onClick={() => selectDate("")} className="calendar-action">
                Clear
              </button>
              <button type="button" onClick={() => selectDate(today)} className="calendar-action">
                Today
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default DatePicker;
