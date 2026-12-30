---
name: main-screen
description: Current dashboard-to-group navigation, expense correction, and balance views
metadata:
  type: workflows
---

# Main Screen

Purpose: describe implemented group navigation, expense workflows, balances, and group transfer.

Last updated: 2026-12-30

## Current Implementation

### Home (Dashboard)

After onboarding, the app lands on `/dashboard`. The dashboard lists every group from the Zustand
store and links each row to `/groups/:groupId`. It does not auto-open a group. Dashboard balance
cards and desktop/tablet sidebar groups share `sortGroupsByRecentExpense`: descending latest
expense `createdAt` per group, then descending group `createdAt` for ties. Groups without expenses
follow groups with expenses. This is recording recency, not expense occurrence time (`when`),
payment activity, or a persisted `lastActiveAt` field. The helper sorts a copy without mutating
store order. Current automated evidence and its limits are recorded in [[testing-strategy]];
no exhaustive source-audit or clean current full-browser sign-off is implied.

### Group Detail Routes

`/groups/:groupId` is an implemented parent route with nested routes for Overview, Activity, Analytics,
Expenses, Add Expense, Expense Detail/Edit, Balances, Members, Categories & Tags, and Settings. The parent resolves the active group's
members, people, categories, tags, expenses, and payments and supplies them to child screens through the
router outlet context. An unknown group shows a not-found state with a return link to the dashboard.

The current child screens are:

- **Overview** — the group's snapshot: local net position, group total in the header, up to six
  members ranked by the number of expenses they paid for, suggested-transfer count, five most
  recent expenses and payments, and a group-only category-spending preview after them with links to full views
- **Activity** — `/groups/:groupId/activity` shows only that group's recorded and derived activity;
  the group sidebar links to it on tablet, while app sidebar Activity opens the cross-group feed
- **Analytics** — `/groups/:groupId/analytics` shows all-time category totals for that group, using
  its own currency even when other groups use different currencies; `/analytics` remains app-wide
- **Expenses** — searchable, filterable expenses with recorded payments interleaved by date when
  unfiltered and date-sorted; compact insights and category analytics remain expense-only
- **Add Expense** — `/groups/:groupId/expenses/new`, with validated local recording and five split methods
- **Expense Detail/Edit** — payer/split breakdown and tags, prefilled editing, and confirmed hard deletion
- **Balances** — payment-aware net positions, suggested transfers, Add payment, Settle up prefill,
  recorded payment history, editing, and confirmed deletion
- **Members** — add existing/new people, edit linked names/icons, and confirmed guarded removal
- **Categories & Tags** — add, edit, and guarded-delete controls for both record types
- **Settings** — editable group name/icon and currency, selective Link/CSV/ZIP export, and confirmed permanent group deletion; no import action

On mobile, the group Settings identity card wraps the group name and summary beside the avatar;
Edit name & icon sits below the text instead of squeezing that first row. Desktop keeps the
single-row identity card.

The group's default route opens Overview. Its recent-activity "View all", "View all balances", and
category-spending "View all" links open the full ledger, per-member balances, and group-scoped
Analytics respectively. Expenses is also available through the sidebar and mobile navigation;
Balances is a group-sidebar link on tablet and desktop and an expanded group-footer link on
mobile; it is not an app-wide destination.

Group Overview's six-category preview and full group Analytics now use the shared compact spending
breakdown: stable-width names, exact amounts, shares of the full group total, divider-free spacing, and
full-width slim bars. Full Analytics adds total/largest-category summary fields. The rows stack in
narrow containers rather than squeezing labels and figures beside a graph. Preview links still open
group Analytics; full group rows still open category-filtered Expenses. All ordinary mobile group
routes now share the centered navbar Add expense action, including Analytics; the floating Add
expense action has been removed entirely. Revised layout/navigation coverage passes in the final
2026-10-11 full browser suite.
See [[dashboard]], [[filtering]], and [[layout-architecture]].
There is no additional group-view tab bar. The large local-balance hero appears only on Overview.
The Members and Suggested transfers cards end in full-width, center-labeled actions with right-edge
arrows. The Members title has no count; "Manage Members (N)" carries the full group count and is
available even when every member fits in the preview. The transfer card lists the first three
suggested payer-to-recipient amounts (or "All square!") and its "View all balances (N)" action
shows the total number of suggestions. Each endpoint now pairs the linked person's avatar with
their name. No payment disclaimer is repeated inside that card. The avatar refinement has no
fresh browser verification; historical layout results do not verify this change.
The two preview cards stack on mobile and tablet, and sit side by side on desktop.
The "Recent transactions" heading and bordered "View all (N)" action sit inside the same card as
the five most recent expense and payment entries (or the empty-state content), linking to the full
Expenses ledger. N counts all of the group's expenses and payments, not just the five shown in the
preview; edit and delete events belong to the separate activity pane, not this card.

The Balances screen has a rounded secondary Back control matching expense detail; it returns to the
originating group screen, including its filter URL. Direct entry without in-app history falls back
to the group's Expenses screen. Group Analytics uses the same Back style without extra top spacing. Group
headers stay visible while scrolling. On mobile, their plain text-and-arrow Back to dashboard link
exits any non-form group screen, including expense detail and Settings; expense forms return to
Expenses first. The desktop sidebar still provides All groups. Expenses scrolls the main pane at
all widths, with the title/subtitle and filter controls sticking below the group header after
insights pass. The ledger has no inner vertical scrolling or ten-entry height cap at any width;
the main pane reaches the last expense/payment row. Members retains a bounded list. Mobile Categories & Tags
scrolls only the main pane between sections and the content of each 50vh card independently; the
browser window does not scroll. The section titles and Add buttons sit above the cards, not sticky
inside them; the visible page title is omitted. Add/Edit category and tag forms open in dialogs
at every width. On tablet the bounded cards stack vertically; desktop keeps them side by side. See
[[layout-architecture]] and [[filtering]].

On desktop, the activity panel follows group routes except Settings, including expense forms;
the group header no longer has a redundant three-dot shortcut to Settings. The group sidebar
and mobile footer retain Settings navigation. See [[layout-architecture]].

The Overview member preview counts each expense once per member with a positive paid contribution,
even when multiple members pay for the same expense. Higher counts appear first; equal counts and
members with no payments are ordered alphabetically by name. Only six members are shown; the Members
route still lists the entire group. The heading stays "Members" at every width and the footer CTA
always shows the full count. The mobile Members footer and member chips still open the full list.

Changing currency when expenses or payments exist requires confirmation: saved amounts retain their numeric
values and are displayed under the new currency label without exchange conversion. The same
integer hundredths are used for every group currency. See [[money-representation-and-rounding]].

On mobile, the centered navbar Add action opens the entry form from every ordinary group screen;
desktop/tablet retain their existing Overview and Expenses creation links. The mobile primary row
is Overview, Expenses, Add, Members, More. More expands a second row above it for Balances,
Analytics, Activity, Cats & Tags, and Settings; Close replaces More in the bottom-right slot.
Selecting a destination collapses the row, and pathname/group/viewport changes reset expansion.
The navbar is absent on Add/Edit Expense forms. The Add link retains current query parameters so
the form's Back to expenses control preserves filters. These navigation changes and revised
browser coverage pass in the final 2026-10-11 full suite. See [[layout-architecture]].

Successful saves return to the expense list and update overview/sidebar balances through the
shared store. Failed saves retain form inputs and show an error; cancellation writes nothing.
Submissions are guarded against repeated clicks.
Dashboard and sidebar group rows link to the Overview. The sidebar group-list items display the
local member's calculated net position derived from expense allocations and recorded payments.

The group outlet is keyed by `group.id`. Changing the active group remounts child screens and
resets their form/editor state, including category and tag editors.

---

## In-Group Experience — Current and Planned

The following sections distinguish the existing expense list and entry form from the remaining
target experience. Delivery priorities live in [[product-roadmap]].

### Expense, Payment, and Balance Views

Overview is the default route. Expenses interleaves dated expense rows and distinct green payment
blocks with a transfer icon when unfiltered and date-sorted; filtered and non-date-sorted expense
views hide payments with explanatory copy. Balances shows each member's net after group payments,
current suggested transfers, and a recorded-payment history. Neither view uses a new tab bar.
Net per member and Who owes whom stack on mobile and tablet; desktop retains side-by-side cards.

- Add payment accepts a positive amount between two different group members with an editable
  date/time and optional tags, but no category. One payment is scoped to one group; the user
  allocates any cross-group outside payment manually.
- Add payment, Settle up, and Edit open the same modal rather than an inline form. **Paid by** and
  **Received by** use searchable group-member dropdowns with each person's avatar and name.
  Payment date/time uses the expense form's styled date and 12-hour hour/minute/AM–PM controls;
  new payments start with today's date and the current local time, while edits restore their saved
  date/time. **Clear time** empties Hour and Minute without changing the selected date; time remains
  required before saving.
- Payment Add/Settle up/Edit Amount uses the same shared input helpers as Expense Add/Edit:
  three-digit comma grouping, digits and one decimal point only, and an eight-whole-digit/two-decimal
  entry cap without rounding. Formatting preserves entered decimal text and keeps commas out of
  form values and stored hundredths. Existing/suggested prefills are displayed without silently
  truncating saved values; the cap applies when the user changes the input. Save-time positive/safe
  amount validation and overpayment warnings are unchanged. Payment formatting/entry-limit browser
  cases pass in the clean 2026-11-09 full browser run; see [[testing-strategy]].
- Settle up preselects the suggested payer, recipient and amount. An amount beyond the suggestion
  warns without blocking the save. Suggested transfers appear as separate, softly tinted cards
  with From/To avatar-and-name columns, a centered direction arrow, and names that wrap rather than
  truncate. An amount row beneath them emphasizes the total and keeps the content-sized Settle up
  button aligned right and prominent in a solid brand color. The introductory payment explanation
  above the cards serves as the only disclaimer. Editing and confirmed deletion recalculate balances.
- Payments are made outside Split Slate and recorded locally; neither suggestions nor opening the
  form moves money. Expenses and category spending/insights remain unchanged. No binary settled
  toggle, automatic confirmation, or notifications are implemented. See [[settlement-recording]].
- The Balances view has no suggested transfers for a solo group (net = 0 with one member) and
  explains its personal-spending purpose. Suggested payments do not record repayments.

### Current Expense List

- Expense name
- Total amount
- Paid by (member name)
- Local date and 12-hour time (`when` — the actual expense time, not `createdAt`)

Expenses and visible payments default to `when` descending. Added-date sorts instead order the
unfiltered merged timeline by each record's `createdAt`; filtered/non-date sorts remain expense-only.
See [[filtering]] for the ten current modes and their verification limits.
Expense rows show the local date as `12-Jan-2026` and local
12-hour time as `03:45 PM` beneath the
amount, plus payer names and the category icon beside the name. Names link to detail, which offers
editing, quick category/tag changes, and confirmed deletion.
On mobile, full-ledger and recent Overview rows let expense titles wrap beside the category icon;
supporting text follows the title and the amount moves below it (with date/time alongside or below
the amount in the full ledger). The full ledger also spells out the category name before the payer
and split details; Overview already names the category. Tablet and desktop retain their existing
side-by-side rows and ledger metadata.
Detail distinguishes the occurred date/time (separate Date and Time lines in the banner) from the
recording date (`createdAt`) shown
as a quiet "Recorded by [name] · [date]" line between the banner and the Paid by/Split cards. Its
tags span a full-width banner row.
If present, the optional plain-text description appears in a full-width themed card after the
recording line and before Paid by/Split. Line breaks and internal spaces are preserved, long
unbroken text wraps, and HTML-like content is displayed as text rather than interpreted. Missing
descriptions produce no empty card. Description regressions passed in the approved focused batch:
299 expense/import-export unit/store cases and six desktop/mobile description browser cases.
Description cases also passed after the MoneyInput refactor in the scoped 543-unit/store and
three-file browser batch. Its initial seven failures were resolved in a passing eight-case focused
rerun after test-only fixes; this is not a fresh full-suite pass. See [[testing-strategy]].
The full ledger and recent Overview entries show up to three colored tags and reveal further tags
with a separate Show more control. The list now has real-time name, date, category, tag,
payer, involved-member, split-type, and amount filters with an active count and clear action.
Mobile hides the redundant results count until a filter is active; desktop retains the unfiltered
count, and invalid bounds still show a correction message.
The compact Expense insights card shows matching count, total, rounded average, and top category;
it does not show member contributions or settlement balances. The group header retains the
full-group total, and a separate link opens full-group Balances. Invalid filters suppress the summary.
Unavailable selected option IDs are pruned when the list remounts. Desktop/mobile browser journeys
exercise the controls and pass in the 2026-10-05 full run; see
[[filtering]] and [[testing-strategy]].

### Mobile Expense Form Scrolling and Root Scaling

The mobile Add/Edit Expense page previously left document scrolling unlocked while the main pane
was scrollable. The form now scopes overflow to `#main-content`, fixes the body, clips the document and shell, and
removes the main pane's reserved bottom-footer padding (the footer is hidden on expense forms).
The form and split editor do not add inner scroll areas. The Save/Cancel toolbar remains after the
fields and sticky at the bottom of the main scroll pane. The 2026-10-08 pre-scaling browser suite
verified the last split row and Save/Cancel access at 320px by 700px without a second document or
form scroller. The later root-scaling refactor keeps the 16px reference root at widths of 400px and
above and reduces it gradually to 14px below that range. Fonts, rem component dimensions, and
spacing follow the root; structural navigation breakpoints do not change. The 2026-10-10 full
post-scaling browser suite passes 314 cases with 18 expected project-specific skips and no failures.
See [[layout-architecture]] and [[testing-strategy]].

### Expense Recording

- **Add Expense** button — always visible and prominent
- Add/Edit now starts with **Expense details**: Date and time, Expense name, Amount, and Category.
  Amount receives autofocus. **Payment and split** contains payer and participant controls.
  On mobile these are separate stacked cards followed by the closed-by-default **Optional details**
  disclosure; desktop keeps Optional details beneath Expense details beside Payment and split.
  The disclosure contains Description, Tags, and the existing-attachments notice. Opening it
  does not save data, and its closed state does not clear prefilled fields. The approved audit
  repaired browser access to hidden optional controls and date/time placement assertions, and added
  autofocus/draft-preservation regressions. The full run had 12 failures; all failing scenarios
  subsequently passed in a 22-case focused rerun, without application behavior repairs. This is
  not a fresh clean full-suite sign-off. See [[testing-strategy]].
- **Description (optional)** is a multiline field inside Optional details in Add/Edit. Saving trims outer
  whitespace while preserving internal spacing and line breaks; a blank field means no saved
  description and clears a previous one on edit. Historical expenses open with an empty field;
  editing a name while retaining the prefilled description preserves it. No rich-text editor,
  editor dependency, or database migration is introduced. Link/CSV/ZIP transfer and whole-app
  backup/restore retain descriptions and accept older records/files without them. Added form,
  persistence, transfer, restore, and responsive description coverage passed in the focused
  299-unit/store and six-browser batch before the shared MoneyInput refactor, and again in the
  subsequent scoped 543-unit/store and three-file browser batch. See [[testing-strategy]] for the
  separate passing eight-case follow-up, exact failures, and verification limits.
  See [[string-input-normalization]], [[import-export]], [[full-backup]], and [[indexeddb-schema]].
- The form defaults to today's local date and current local time at opening, the group's most used
  active category (alphabetical on ties or without history; see [[category-management]]), one payer, and an equal split among all group members. Participants can be deselected;
  solo groups are supported. Editing restores the saved date/time rather than replacing it with now.
- Date and time entry uses a styled date field and 12-hour hour/minute controls with explicit AM/PM.
  The shared picker date and hour/minute numbers inherit the same font family and use the same
  0.9375rem size and 800 weight in expenses and payments; other date inputs are unchanged.
  Responsive picker typography cases passed in the scoped desktop/mobile browser batch.
  The form still submits a local `YYYY-MM-DDTHH:mm` value in 24-hour notation for validation and
  storage; 12 AM maps to 00:xx, and 12 PM maps to 12:xx. Editing reconstructs the 12-hour display
  from the saved local time without changing an untouched timestamp.
- Every date field opens the shared `DatePicker` calendar instead of the browser's own. The browser
  popup was replaced because CSS cannot theme it. The native date input stays underneath for typing,
  validation, and accessibility; Space, F4, and Alt+Down open the shared calendar from it. On touch
  devices the calendar button covers the whole field, since tapping a native date input opens the
  system calendar. The calendar is a native popover so it can sit above modal dialogs and scrolling
  panels, and Escape closes only the calendar. React bubbles toggle events, so the picker stops them
  from reaching the enclosing Filters `details`. Weeks always start on Sunday. Firefox and Safari
  behavior is not verified. See [[filtering]].
- Every native date field uses a four-digit year entry limit: expense/payment dates and both expense
  date-filter bounds. Native controls are bounded to `0001-01-01`–`9999-12-31`; a shared input limiter
  discards year digits after the fourth without changing month/day or adding a year-length error.
  Shared keyboard tracking blocks further digits after four year keystrokes so native segmented
  inputs do not roll those digits over; clearing or moving to another date segment resets typing.
  The limited value is restored directly to the native input even when React's value is unchanged.
  Clearing and reentering the date remains supported; existing date/time validation is unchanged.
  Shared helper and desktop/mobile year-limit coverage passed in the scoped batch; future
  execution requires approval. See [[testing-strategy]].
- Shared picker validation messages appear beneath their respective field: missing/invalid date
  under Date, missing/out-of-range time under Time, and both messages when both parts are invalid.
  Only the affected field receives error styling and an accessible description; Hour and Minute
  share the time message. Invalid local clock-transition times are time errors. Correcting one
  part removes only its own message. This applies to expense Add/Edit and payment Add/Settle up/Edit
  without changing combined `when` validation or persisted timestamps. Shared helper and responsive
  error-placement coverage passed in the scoped unit/browser batch. See [[testing-strategy]].
- Expense Add/Edit total amounts filter typed and bulk-inserted text to digits and one decimal
  point, then keep at most eight whole-number digits and two fractional digits without rounding.
  Further digits typed at the end are ignored; bulk-inserted/pasted values keep the first eight
  whole-number digits and first two fractional digits. This limits new entry to `99,999,999.99`
  without a maximum-amount error or warning. The same cap applies to every monetary field through
  shared `MoneyInput`: payment Amount, payer contributions, Unequal/Adjust values, and minimum/
  maximum amount filters. Shares/percentage ratio precision is unchanged. Letters, exponent
  markers, signs, whitespace, grouping separators, and other punctuation are removed rather than
  interpreted; Adjust alone retains a leading minus sign.
  Monetary validation still independently rejects more than two fractional digits from
  programmatic callers, zero/invalid totals, and unsafe values; input limiting does not replace
  save-time validation. Store/import safe-integer and aggregate limits are unchanged; the new
  eight-digit limit applies only to user entry, not historical/imported prefills at render time.
- Expense Add/Edit and payment Add/Settle up/Edit **Amount** inputs visually group the whole-number portion in threes,
  independent of currency: `1234567.89` displays as `1,234,567.89`, including for INR. Decimal text,
  trailing decimal points/zeros, and accepted two-place precision remain intact without Number
  conversion.
  The shared Input's optional display formatter keeps commas out of React Hook Form values and
  preserves selection/caret positions through typing and reformatting; Backspace/Delete skip a
  display comma to delete the adjacent digit. Pasting grouped text is sanitized before regrouping.
  Payer contributions, Unequal/Adjust values, and amount-filter bounds also use the shared
  `MoneyInput`; their values and numeric suggestions use the same display-only input grouping.
  Saved/derived currency-formatted totals retain their locale grouping, while shared formatter
  options expose future locale/grouping/currency-label preferences without implementing a
  preference UI. Parsing and stored hundredths are unchanged. Helper implementation and unit
  coverage live under `src/shared/` so monetary fields use one contract.
  Expanded helpers and format options passed in the 543-case scoped unit/store batch; lint,
  TypeScript, and 17-file formatting passed. The three-file browser batch recorded 187 passes,
  7 failures, and 4 expected viewport skips. Unequal/Adjust, payment, and historical monetary
  prefill cases passed there; payer/filter/historical-Shares test fixes then passed in an eight-case
  desktop/mobile focused rerun. No fresh full-suite/build/PWA pass is implied. Future execution
  requires approval; see [[testing-strategy]]. Future monetary fields must
  reuse `MoneyInput`, `formatCurrency`, and shared amount-input helpers instead of feature-local
  formatting or caps; see [[money-representation-and-rounding]].
- The shared expense/payment Hour and Minute inputs filter non-digits before limiting the result
  to two digits, so bulk insertion cannot retain letters or lose valid digits to an earlier raw-text
  length limit. AM/PM controls, padding, time-range checks, and empty-minute
  Backspace navigation are unchanged. Hour auto-advance occurs only when its cleaned value changes
  to a valid advancing value; typing a rejected character into a valid hour does not steal focus.
  New browser coverage exercises amount Add/Edit, typing/bulk insertion, range/precision validation,
  and payment time Add/Edit; these revised checks pass in the final 2026-10-11 full browser suite.
  Save/reload checks wait for the post-save screen rather than interrupting an in-flight write.
- **Clear time** replaces **Use current time** everywhere the shared picker is used: Expense
  Add/Edit and payment Add/Settle up/Edit. It empties Hour and Minute while preserving the selected
  date and AM/PM setting. New records prefill the device's current local time once when the form
  opens; the default is also present in the form value, so it can be saved without manual entry.
  Clearing does not reapply the default on rerender or submission. Manual entry remains available,
  and saving a cleared time is rejected until a valid time is entered. Default/clear/edit browser
  coverage passed in the scoped desktop/mobile batch; future execution requires approval.
- The shared expense/payment picker advances Hour to Minute on mobile, tablet, and desktop after a
  valid two-digit 12-hour value or a single digit from 2 to 9; an initial 0 or 1 waits for a second
  digit. Backspace in an empty Minute field returns focus to the end of Hour; deleting minute digits
  first stays in Minute. At every width, split-participant rows toggle when clicked outside an
  editable value field and show a brand-colored selected background and border. **Select all** sits
  below the split-method tabs and toggles the entire participant list. The Add/Edit form can also
  create and select a new tag in a modal without clearing the unfinished expense.
- In the expense form, Add new category and Add new tag sit beside their choice pills at every width
  with dashed borders. Each split-participant row displays a profile icon and name, then a live
  currency-formatted owed amount, then a compact numeric input when applicable; unselected rows
  show zero. Equal places the computed amount to the right of the name. The row wraps at narrow
  widths instead of clipping. The Unequal tab retains the stored `amount` method; per-person split
  inputs filter nonnumeric characters while allowing negative Adjust values and preserving save
  validation. See [[split-types]].
- One or multiple payers, all five split types, and existing optional group tags are supported.
- React Hook Form and Zod validate input; the store revalidates current persisted references and
  saves the expense plus frequent-payer ranking atomically in IndexedDB.
- A missing local membership blocks the recording UI. With no active category, the form remains
  available and offers Add new category; a category is required before saving. Receipts remain
  pending. Expense
  Add/Edit and detail support tag creation on mobile, tablet, and desktop. The existing tag modal
  retains its fixed heading/close control and Cancel/Create tag footer with body-only scrolling;
  creating selects the new tag without clearing expense drafts. Revised creation/editing,
  cancellation, suggestion, and responsive modal coverage passes in the final 2026-10-11 full
  browser suite. See [[split-types]],
  [[tag-management]], [[paid-by]], and [[money-representation-and-rounding]].

### Expense Correction

Editing reuses the entry form, restoring saved paid amounts, participant selections, and split
metadata. Updates preserve creation metadata and existing attachments. An unchanged inactive
category may be retained; a different selection must be active. Saving returns to detail;
cancelling writes nothing. Failed saves retain inputs for retry.
Detail category and tag selection instead quick-save only those references without rebuilding
allocations; see [[expense-edit-delete]]. On mobile, detail shows Paid by above Split in full-width
cards; tablet and desktop keep the existing two-column layout.

Detail deletion requires confirmation and atomically removes the expense and owned receipts,
refreshes frequent payers, then returns to the list. All balance displays derive the updated store.
Missing or cross-group detail/edit IDs show a not-found state. See [[expense-edit-delete]].

### Group Settings and Transfer

- Delete group prompts for irreversible confirmation, atomically removes group-owned records,
  preserves shared contacts, and returns to the dashboard. See [[group-deletion]] and [[full-backup]].
- Group export is implemented in Settings. Only required group information is initially selected;
  the sender can add categories, tags, members, expenses, and available receipt attachments.
- Expenses automatically select and lock categories and members. Receipts automatically select and
  lock expenses and its dependencies. Explanatory dialogs state why; deselection releases the locks.
- Link, CSV, and ZIP are available without receipts. Receipt selection disables Link/CSV and leaves
  ZIP as the complete transfer. Link generation has a 32,000-character ceiling and displays a
  privacy warning; all formats validate the same versioned snapshot. See [[import-export]].
- CSV/ZIP import is available from `/import`, reached from welcome or dashboard rather than Group
  Settings. Group Settings contains only the export action; import creates a separate editable group
  and does not belong to the current group.
- Human-readable Link/PDF/Excel settlement sharing remains a separate future settlement feature.

---

## Related

- [[onboarding]] — how the user arrives at the main screen for the first time
- [[dashboard]] — current dashboard and planned cross-group sections
- [[layout-architecture]] — current route-aware sidebar/footer and responsive scrolling
- [[balance-calculation]] — how the Balances view derives its data
- [[solo-group-support]] — implemented zero-net overview and solo balance behavior
- [[import-export]] — Group Settings export and the separate app-level import flow
- [[product-roadmap]] — delivery horizons, implemented payment recording, and pending settlement sharing
