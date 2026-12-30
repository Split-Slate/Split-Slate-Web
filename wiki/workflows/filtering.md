---
name: filtering
description: Expense list filtering — all supported filter fields and behaviour
metadata:
  type: workflows
---

# Expense Filtering

Purpose: document the implemented expense-list filters, their matching rules, and test coverage.

Last updated: 2026-12-30

## Overview

All ten logical filters on this page are implemented. The expense list defaults to expense date
(`when`) descending and displays name, total paid, payer names, date/time, and category. Names open
expense detail with edit/delete actions.

Filters update in real time. Different filter fields are ANDed together, while multiple selections
inside one category, tag, payer, member, creator, linked-member, or split-type field are ORed. The
expense-list URL is the source of truth: nonempty text/date/amount values use named query
parameters, and multi-selects use repeated parameters (for example `?memberIds=a&memberIds=b`).
Opening or reloading a link restores the filters; navigation to an expense detail or edit screen and
back carries the query along. Other group routes do not retain hidden filter state. Filter edits
replace the current URL entry rather than adding a history entry per keystroke.

Category options pair their native checkboxes with the saved category image through `EmojiImage`;
Paid by, Member involved, and Created by options show the person's saved emoji the same way. Tag
options show a dot in the saved tag color. These decorative markers do not change accessible
checkbox names or matching behavior. They are distinct from active-filter chips, whose fixed
filter-type hues remain independent of a tag's saved color. The category/tag marker cases and
the complete 2026-11-09 application browser batch pass; see [[testing-strategy]]. Expense selection
and its All control are separate from filter checkboxes; see [[expense-edit-delete]].

---

## Filterable Fields

| Field | Type | Notes |
|-------|------|-------|
| Expense name | Text search | Trimmed, case-insensitive partial match |
| Date range | `when` date picker | Inclusive local-calendar from/to bounds on the actual expense date |
| Category | Multi-select | Matches any selected category, including inactive historical categories |
| Tags | Multi-select | Matches when `Expense.tagIds` contains any selected group tag ID |
| Paid by | Multi-select | Matches any selected member in `transactions.paid` |
| Member involved | Multi-select | Matches any selected member in `transactions.owes` only |
| Created by | Multi-select | Matches when `createdBy` is any selected member |
| Linked to | URL only | Matches any listed member in `createdBy`, `transactions.paid`, or `transactions.owes` |
| Split type | Multi-select | equal / amount / shares / percentage / adjustment |
| Amount range | Number range | Inclusive minimum/maximum against the sum of all paid rows |

---

## Include and Exclude

Categories, Tags, Paid by, Member involved, and Created by each have their own Include switch and
an info button that explains it. Split types has neither. The switch starts on and only decides what
the next click does; it never changes existing marks. On marks an option with a green check
(include), off marks it with a red cross (exclude). Repeating a mark clears it, and clicking in the
other mode switches it. Closing Filters returns every switch to Include and keeps the marks.

- One section can hold both marks. An expense must match at least one included option, when there
  are any, and none of the excluded options. Excluding tags keeps untagged expenses.
- Excluding a payer hides expenses they paid for even partly.
- Member involved checks only `transactions.owes`, for both include and exclude. Creating or paying
  for an expense does not make someone involved: recording an expense is not participation. Payers
  have Paid by, and creators have Created by, which matches `createdBy`.
- Exclusions use the repeated URL parameters `excludedCategoryIds`, `excludedTagIds`,
  `excludedPayerIds`, `excludedMemberIds`, and `excludedCreatorIds`. If a link names an option on
  both sides, exclude wins.
- A section counts as one active filter whichever marks it holds. Excluded chips read "Tag: not
  Work" with a red dashed style; included chips keep their filter-type hue. PDF filter summaries
  list exclusions separately, such as "Created by" and "Not created by".
- One switch per section was chosen over one shared pinned switch, which would also appear to
  control dates, amounts, and split types.

### Linked To (URL Only)

`linkedMemberIds` matches an expense where the member is the creator, a payer, or in the split. It
has no Filters section or exclude form; it appears only as a removable "Linked to: Name" chip, counts
as one active filter, and adds a "Linked to" line to PDF summaries. Blocked member/contact removal
links use it because they must list every blocking expense; see [[member-management]]. Keeping
creator matching inside Member involved for those links was rejected.

On 2026-12-30 the type check, lint, formatting, and all 799 unit tests in 52 files pass. Eleven
targeted browser cases pass on both desktop and mobile projects: mark mixing, option images, every
filter field, both removal links, and chip colours. The rest of the browser suite has not run since
these changes. See [[testing-strategy]].

---

## Behaviour

- Filters are applied in real time as the user changes selections.
- All active filter fields are ANDed together; selections within one multi-select field use OR.
- The visible active count counts logical fields, not individual selected options. Date bounds count
  as one field and amount bounds count as one field.
- **From date** and **To date** use the shared themed calendar described in [[main-screen]]; choosing
  a date or pressing Escape leaves the filters open. Their labels sit beside, not around, the inputs
  so clicks inside the calendar are not forwarded to the field.
- Date values must be real calendar dates and the end cannot precede the start.
- Amount values use fixed two-decimal precision and a safe-integer hundredths limit; the maximum
  cannot be less than the minimum.
- Both amount bounds use the shared `MoneyInput`: eight whole digits/two decimals on typed/pasted
  entry, digits and one decimal point only, and default three-digit comma grouping. Form values and
  URL parameters remain raw decimal text, never grouped strings. Historical larger bounds from a
  URL are formatted without clamping on load; invalid URL drafts remain visible for correction.
  User entry limiting does not weaken schema validation or change the stored expense range.
  Caps/grouping/caret/raw-URL/reload browser coverage passed on desktop/mobile after test-only
  selector fixes: validation text inside the wrapping label changes its exact accessible name,
  so these in-progress-invalid tests use stable input names. Historical URL bounds passed in the
  original batch. See [[testing-strategy]] for the scoped batch and focused rerun, and
  [[money-representation-and-rounding]] for mandatory monetary component/formatter reuse.
- Invalid bounds show field errors and suppress results until corrected.
- Clearing all filters returns to the full unfiltered expense list.
- Empty source and no-match states have distinct copy. The matching-versus-total result count is
  visible on mobile only while a filter is active; desktop continues showing it unfiltered. Invalid
  filters still show corrective status text on both layouts.
- Unavailable category, tag, payer, member, creator, and linked-member IDs, included or excluded,
  are pruned from the URL when the list mounts; clearing removes filter parameters but retains a
  selected nondefault sort. Unknown query fields and invalid split types are ignored.
- Filter state is not written to IndexedDB or Zustand.
- Selected non-search filters appear as removable chips below the search/sort/filter toolbar at
  every screen width, without opening the filter popover. Each selected category, tag, payer,
  involved member, creator, linked member, and split type has its own chip; date bounds and amount
  bounds each share one range chip. Search text stays in the input rather than appearing twice.
  Inactive categories retain their historical label, and invalid range values remain visible and
  removable.
- Removing a chip updates the form and URL immediately, preserves all other filters and the sort,
  and clears both bounds when removing a range chip. Clear all filters remains available. Chips
  use compact 10px-reference text, reduced padding, 10px remove icons, and a 24px minimum height.
  Pills and their labels stay on one non-wrapping row, scrolling horizontally at every screen
  width instead of growing the sticky toolbar. The scroll container reserves 16px of bottom padding
  beneath the pills so overlay scrollbars do not cover them; native non-overlay scrollbars sit
  below the content. Group Analytics category selections show their chips immediately.
  The shared unlayered `button { font: inherit; }` reset overrides ordinary Tailwind font utilities;
  chip font size and line height use explicit important utilities to retain their compact sizing
  without changing the global reset.
- Active chips use nine fixed, distinct filter-type hues: Category purple, Tags blue, Paid by green,
  Member pink, Created by indigo, Linked to lime, Split orange, Date cyan, and Amount gold/yellow.
  Excluded chips are red and dashed instead. All included selections within a type share the same
  colour, independent of selection order, removal, and the saved colour of a tag. Scoped chip
  backgrounds, borders, text, and hue-preserving hover colours have separate light/dark palettes.
  Labels, remove icons, keyboard controls, compact sizing, and horizontal scrolling remain intact;
  colour supplements the labels rather than replacing them. Search remains in its input and has no
  duplicated chip. Matching rules, URL state, and sort behavior are unchanged.
- On group Analytics, clicking a category row opens that group's Expenses route with only that
  category filter active and the default newest-first sort, at every screen width. The link uses
  category IDs rather than names; a chart row combining same-name categories selects all matching
  group category IDs, including inactive historical categories. App-wide Analytics rows remain
  noninteractive. See [[dashboard]].

## Expense Insights

A compact ledger summary sits above the filter controls on the Expenses route; it is not the large
Overview balance hero. It derives from the same matching expenses as the list, independent of
sort order. It shows matching count, total paid, rounded average per expense, and the highest-spend
category. It has no member-by-member disclosure; a separate action opens full-group Balances.
The summary uses a teal-and-warm accent, distinct from Overview's purple position hero, and clearly
labels the figures as matching-expense totals when filters are active.
The group header's total remains the unfiltered group total.

No matches show zero totals. Invalid filter bounds hide insights instead of showing a stale or
misleading total. Multi-payer contributions use stored integer hundredths; a missing member
reference produces an error rather than silently omitting transactions. See [[balance-calculation]]
and [[main-screen]].

On desktop/tablet, the main pane scrolls like mobile so insights scroll away while the group header,
ledger title/subtitle, and search/sort/filter toolbar remain sticky. Those sticky surfaces and the
spacing around the filter toolbar are painted with the solid page background so scrolling rows do
not show through. At every width the ledger uses natural height with no inner vertical scrolling
or ten-entry cap; the main pane reaches the final expense/payment row. Short filtered lists do not
get a fixed-height empty area. On mobile, search fills its own row, with equal-width Sort and
Filters buttons below. Below 768px, Filters and Sort use the shared native modal dialog with
title/close controls, independently scrolling fields, and a fixed footer. Filters retains
Done/Clear all; Sort has Done and closes immediately after selecting an option. Selections update
the URL and results immediately; Done, Close, and Escape dismiss without reverting them. Both
controls restore their trigger focus on dismissal. Height-only viewport changes keep the modal
open; crossing the mobile/tablet boundary closes both controls. Their shared
`expense-controls-dialog` class caps height at 75% of the visible dialog viewport while preserving
the stricter top/bottom clearance. Tablet/desktop retains anchored popovers, with Sort widened to
560px maximum. The 2026-10-12 responsive Sort regressions pass in both projects in the focused
rerun; a fresh clean full-browser result is not established. See [[testing-strategy]].
Both desktop popovers update after filter-value renders and observed form/group-page size changes.
Filtering or validation can remove insights or resize the sticky toolbar without a window event;
re-anchoring prevents a stale fixed panel from overlapping and blocking its own trigger.

## Sorting

The single-choice sort controls have Expense date (`when`: newest first by default, oldest first),
Added date (`createdAt`: newest first, oldest first), Price (high to low, low to high), Name
(A–Z, Z–A), and Group by (same category, same tags) sections. The grid places ordinary sections
in two columns and Group by across both. Added-date URL values are `added-newest` and `added-oldest`;
expense-only added-date ties use newest `when`, then expense ID. Price is the sum of
all payer amounts in fixed hundredths, not a single payer's contribution. Name sorting is
case-insensitive. Category grouping orders category names alphabetically; tag grouping compares
the entire set of tag IDs, independent of the order they were assigned, then orders those sets by
their tag names. Each expense appears once, without category/tag headers. Untagged expenses and
expenses with an unavailable category appear after named groups in their respective modes. Within
a matching name or group, ties use newest expense date first, then expense ID for a repeatable
order. Sorting runs after filtering and does not contribute to the active-filter count. A
nondefault selection uses the `sort` query parameter; unknown values fall back to newest. It
survives reloads and expense-detail navigation. Clear all filters retains the selected sort;
returning to newest removes `sort` from the URL.

External payments join the timeline only for unfiltered expense-date or added-date sorts. The
merged timeline uses `when` or `createdAt`, respectively, in the selected direction; otherwise
expense entries retain the selected expense sort instead of being re-sorted by date.
The 2026-10-08 pre-scaling full browser suite verified the previous eight sort modes on
desktop/mobile after correcting that timeline merge, not the two new added-date modes or the
current mobile Sort dialog. Unfiltered desktop status
includes the payment count, including zero; filtered results remain expense-only. See
[[settlement-recording]] and [[testing-strategy]].

## Filtered PDF Download

**Download PDF** on Expenses opens **Choose PDF fields**. The form uses react-hook-form/Zod and
the existing native dialog layout and checkbox styling. Options are Expense name, Amount, Paid by,
Expense date, Added date, Category, Tags, Description, Split method, and Member shares. Sl. No. is
automatic, not an option. At least one selectable field is required; clearing every checkbox shows
an error and disables Generate PDF. Chosen expense fields and member shares appear together in one
table. There is no separate share matrix, repeated member band, member-total summary, or stacked
Paid/Owes cell. A share-only selection prints serial numbers and member columns without exposing
unselected expense names or metadata. Selected checkboxes contain their selection-position number;
new selections append, removals renumber, and reselected fields move to the end. Columns follow this
order after Sl. No.; Member shares expands at its chosen position, with members kept in group order.

**Generate PDF** revalidates the current filters and selected sort with the same
`filterExpenses`/`sortExpenses` helpers as the list. It reports every matching expense, not a
viewport capture or arbitrary row limit. The document retains readable filter labels and counts;
total spending is shown only when Amount is selected. Repayments are excluded. The separate
Balances download remains direct and fixed-template, without this modal or field preferences.

Selections are reloaded on every modal open from localStorage key
`split-slate-expense-pdf-options`. Only successful generation/download initiation saves the latest
selection and order. Loading/validation deduplicate and remove unknown saved fields without
canonical reordering. Draft checkbox edits, Cancel/Close/Escape, blocked attempts, and failures leave saved preferences
unchanged. Defaults apply when stored options are missing or unusable; blocked writes do not stop
the PDF and show a preference-saving notice. See [[import-export]] for versioning/recovery details.

Member/payer filters select whole expenses. If Member shares is selected, every group member with
an owed allocation in at least one matching expense gets a column, even if another person selected
the expense through a filter. Non-applicable allocations are blank; saved zero shares remain visible.
Paid by uses actual payer names and, for multi-payer expenses, exact contributions. Ratios never
recalculate stored owed amounts. Each column takes the larger of its actual-font bold-header and
regular-body line widths plus padding/tolerance, without character-count estimates or stretching.
Columns blank across all matching rows are omitted, including individual member columns; zero is
a value, while null/undefined/whitespace-only strings are empty. Omission leaves saved selections
and the relative order of remaining columns unchanged. Description alone is capped at 240 points
and word-wrapped; long tokens receive invisible break opportunities without truncation. All other
columns remain uncapped. Body text stays 10.5 points with a compact header. The page widens to fit
all columns; it does not split people or duplicate rows horizontally. Pagination is vertical only,
with repeated column headings. PDF viewers provide horizontal zoom/pan, not an embedded table
scrollbar. See [[import-export]] for the supported page-width limit and explicit rejection behavior.

Invalid filters, no group expenses, and no matching expenses disable the action with a reason.
Availability is checked again on Generate and empty data is rejected before loading PDF fonts.
If every selected field would be omitted, Generate is disabled with an explanation; no Sl. No.-only
PDF or preference save occurs. A group with repayments but no expenses cannot export either PDF.
The action has an in-progress state,
duplicate-click guard, and retryable error display. It uses a local PDF engine and bundled fonts,
not a print dialog, remote service, or group-transfer package. See [[import-export]] for the PDF
contract and limitations, and [[balance-calculation]] for the separately scoped Balances PDF.

The user-supplied PDF exposed layout failures for eight expenses and 12 members. An initial
split-table repair passed 12 focused PDF cases and `pnpm exec tsc -b`, including a one-page
landscape fixture in memory. The user then approved the current single-wide-table/font-measured
design, superseding that repair. Revised cases cover the same eight-expense/12-member fixture,
all 25 populated member columns, true font widths, empty-column omission, numbered selection/order
persistence, zero values, blocked empty downloads, capped descriptions, geometry limits, and vertical
PDF generation. The approved initial batch now records **757 unit passes and one report-data
fixture failure across 758 cases/50 files**, passing TypeScript, both production builds, **22 PWA
cases**, and **12 landing cases**; lint and repository formatting fail. The completed full browser
batch records **617 passes, 44 skips, and seven failures across 668 combinations** in 26.6 minutes.
**All 28 report-browser cases pass.** Six failures are three ambiguous filter-status assertions
on both projects; the remaining desktop activity-panel 30-second timeout has no proven cause.

Approved handler/fixture/filter-locator repairs and scoped formatting are applied. Post-repair
lint, formatting, TypeScript, both builds, and an isolated 758-case full-unit run pass. A preceding
concurrent unit run retains one ZIP timeout that passes unchanged in isolation. The 35-case focused
browser batch records 31 passes/four failures; its unchanged single-worker recheck passes all 35
selected cases with default timeouts, including all six original filter combinations. Post-repair
PWA checks pass all 22 cases; separate production first-use offline expense/balance smoke and
extracted PDF zero/omission/amount checks pass on both layouts. Focused follow-ups are not a clean
full-browser rerun. Preserve all initial/intermediate failures; see [[testing-strategy]] for evidence.

Real eight-expense/12-member expense, balance, and long-description PDFs were generated without
page errors on desktop/mobile Chromium emulation. Modal screenshots and sampled rendered PDF
pages were reviewed: the original-size expense fixture occupies one 1776.17 × 595.28-point page
with blank Tags/Description omitted, and long descriptions wrap/paginate vertically to two pages.
The synthetic balance layout sample does not independently reconcile financial totals. Separate
production smoke checks confirm first-ever expense and balance downloads offline after renderer/font
precache, numbered boxes without checkmarks, retained zero shares, omitted uninvolved-member columns,
and expense-only preferences. This is not physical-device, installed-app/OS, Safari/Firefox,
exhaustive visual, or general script/emoji verification. No commit, push, or deployment occurred.
See [[import-export]]; historical filter evidence below retains its original scope.

## Tests

`src/features/expenses/tests/utils/expense-filters.test.ts` directly covers all matching modes,
AND/OR behavior, local inclusive dates, fixed precision, safe amount bounds, active-field
counting, empty inputs, invalid ranges, and removal of unavailable option IDs.
It covers the previous eight sort modes, exact multi-tag grouping, URL round-tripping, unknown sort values,
and source immutability.

`src/features/group-detail/tests/utils/expense-insights.test.ts` checks multi-payer paid/owed/net
allocations, empty and single-expense results, category ranking, and missing member guards.
`src/features/expenses/tests/browser/expense-filters.e2e.ts` manipulates every filter on desktop and
mobile, verifies validation and clearing, confirms state survives child-route navigation, and
deletes a selected tag while the list is unmounted. When the list remounts, selected category, tag,
payer, and involved-member IDs that are no longer available are removed automatically.
The approved 2026-10-12 audit updated those tests to use Expense date and responsive Sort controls.
Added coverage checks added-date ordering with payments, URL retention, and mobile Sort fixed
controls, scrolling, Done/Close/Escape, focus return, height-only resize, and breakpoint teardown.
The complete unit suite passes. Sort actions now use `.click()` plus URL/order assertions because
mobile selection removes the radio before `.check()` can confirm its state. All four affected Sort
scenarios pass on desktop/mobile in the 22-case focused rerun. The original full run had 12 failures;
this is not a fresh clean full-suite result. See [[testing-strategy]] for evidence and scope.
New chip cases cover every selected option, independent removal, range clearing, invalid/open-ended
values, inactive Analytics selections, stale-option pruning, reloads, long labels, single-row
horizontal scrolling, scrollbar clearance, compact typography/padding, 24px minimum controls, and
keyboard removal at mobile/tablet/desktop
widths. Mobile modal cases cover scrolling, live selections, Done/Close/Escape, clearing with sort
retention, focus return, height-only resizing, and switching to tablet. Compact-size assertions
previously exposed the global button-font reset; the explicit compact font override now passes.
The latest chip/modal/horizontal-scroll cases and a popover-trigger overlap regression pass in the
final 2026-10-10 full browser suite. Eight production responsive/offline smoke cases at 280–1920px
also pass. See [[testing-strategy]].

The subsequent filter-type colour change is covered by the final 2026-10-11 full suite. Added light/dark
browser cases at mobile/tablet/desktop widths check seven distinct colours, at least 20 degrees
between border hues, consistent same-type styling, 4.5:1 text contrast on normal/hover backgrounds,
and stable colours after keyboard removal and reload. These revised checks pass; future execution
requires explicit approval. See [[testing-strategy]].

`src/features/group-detail/tests/browser/group-overview-navigation.e2e.ts` adds group Analytics
drill-down cases at narrow-mobile, tablet, and desktop widths, covering active category selections,
URL encoding, fresh filter state, reload, clearing, keyboard activation, and same-name historical
categories. These cases pass in the final 2026-10-10 full-browser suite (389 passes, 21 expected
viewport skips, no failures), using the responsive Filters dialog/popover controls. Earlier
Analytics-specific smoke checks verified clickable amount cells and offline navigation; the latest
production smoke matrix also verifies filtered reloads and saved themes. See [[testing-strategy]].

---

## Related

- [[main-screen]] — expense list where filtering is applied
- [[domain-models]] — Expense fields that filters operate on
- [[split-types]] — split type values used in the split type filter
- [[tag-management]] — group tag records and optional expense references
