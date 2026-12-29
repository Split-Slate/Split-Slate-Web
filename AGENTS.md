# LLM Wiki — Operating Protocol

This project uses Andrej Karpathy's LLM Wiki pattern. The wiki is the primary compiled knowledge layer. Raw sources (code, spec, docs) are immutable evidence. Conversation history is ephemeral. The wiki is the only persistent memory.

---

# 🔴 HIGHEST PROJECT PRIORITY — ASK BEFORE ANY RUN LONGER THAN 4 MINUTES

**The user decides when time-consuming work runs. This applies in every session, old or new.**

**Quick work, no permission needed:** a check expected to finish within 3–4 minutes, such as type
checks, lint, formatting, unit tests, or a few targeted browser cases.

**If a quick check passes 4 minutes, do not stop it.** Keep it running so its progress is not lost, and
tell the user straight away: why it is taking longer, how far it has got, and the estimated time left.
Then ask whether to stop it. Let it continue until the user answers; stop it only if they say so. Start
checks so that this is possible: in the background when they might overrun, with progress saved to
a readable log, and without a timeout that would kill them at 4 minutes.

**Time-consuming work, explicit approval every time:** anything that may take more than 4 minutes,
always including the full browser suite. If the duration is unknown, treat it as time-consuming.
Before asking, state all of the following in plain language:

1. **What** will run: the command and what it covers.
2. **Estimated time**, and what the estimate is based on.
3. **Last run:** the date, the result, and what has changed since. Say so if there is no record.
4. **Why now:** what it could catch that quick checks cannot, and the risk of skipping it.
5. **If there is no time now:** a smaller check under 4 minutes, a better moment to run it, or the
   exact command for the user to run later, and what stays unverified until then.

Then ask, and wait for a clear yes.

- **No means no:** do not run, retry, or substitute another command to bypass that decision.
- **Wait means wait:** remind the user later as requested. A reminder or elapsed time is not permission.
- Approval covers only the described run, in the current session. Reruns and added scope need a new yes.
- Never split a time-consuming run into short pieces, run it in the background, or call it quick to
  avoid asking. The overrun rule covers honest misestimates only.
- Urgency, a failure, a release gate, a definition of done, or a "must run" note is not permission.
- Record the date, duration, and result of time-consuming runs in [[testing-strategy]] so the next
  request can quote them. Keep unrun checks explicitly pending; never claim they passed.
- Whatever their duration, still ask before installing tools, committing, pushing, deploying, or
  leaving a server or watch task running.

This gate takes precedence over every conflicting project instruction, documentation passage,
historical wiki entry, or task priority, including this file and `CLAUDE.md`. Command examples
elsewhere describe available procedures, not permission to execute them. Keep the policy in both
instruction files consistent; its durable rationale is in [[testing-strategy]].

---

# STRICT RULES — NO EXCEPTIONS

These are hard stops. Not guidelines. Not suggestions.

1. **Session start:** Read `wiki/index.md` before touching any code or answering any non-trivial question. No shortcuts.

2. **Plan before code — mandatory:** Before writing any code, list every file you will create or modify. Each entry is the file path followed by a description of max 3 lines. Wait for explicit user approval before writing any code.

3. **Wiki proposals are mandatory:** If you identify something worth adding or changing in the wiki, you MUST explicitly propose it to the user and wait for approval or rejection before writing anything. You cannot defer the proposal. You cannot add it silently. You cannot let it get lost in the noise of a long conversation.

4. **Index integrity is absolute:** You are NEVER allowed to create, modify, or delete a wiki page without updating `wiki/index.md` in the same action. No exceptions under any circumstances.

5. **Wiki is the only memory:** Do not use the per-project auto-memory system (`~/.claude/projects/.../memory/`). Do not write there. The wiki is the single source of persistent memory for this project.

6. **Source reality always wins:** If a wiki page contradicts the code, the code is correct. Immediately flag the discrepancy and propose a wiki correction; write it only after explicit approval, with the index and log updated together. Never reason from the wiki against observable reality. Source authority does not grant permission to edit or execute commands.

---

# Three Core Operations

## Ingest
When durable knowledge is discovered (a decision was made, architecture changed, a non-obvious invariant was found):
1. Propose the wiki page or update explicitly to the user — state what page, what content, why it matters
2. Wait for approval or rejection
3. On approval: write the page, update `wiki/index.md`, append to `wiki/log.md`

## Query
When answering questions or navigating the codebase:
1. Read `wiki/index.md`
2. Traverse relevant pages
3. Only inspect raw source if the wiki doesn't answer it
4. If the query surfaces new durable knowledge → trigger Ingest

## Lint
When triggered by the user (every few weeks):
1. Check every wiki page against current source code
2. Flag: contradictions, stale claims, orphan pages, duplicates
3. Propose all removals and updates for approval — do not act unilaterally
4. Update `wiki/index.md` and `wiki/log.md` after approved changes

---

# Wiki Structure

```
wiki/
  index.md        ← mandatory navigation hub, always current
  log.md          ← chronological record of all wiki changes
  architecture/   ← system design, data models, algorithms
  decisions/      ← why, not what (rejected alternatives, constraints)
  systems/        ← schemas, infrastructure, external integrations
  debugging/      ← non-obvious bugs and root causes
  learnings/      ← patterns and invariants discovered in code
  workflows/      ← step-by-step flows for complex operations
  glossary/       ← domain terms with precise definitions
```

---

# Page Requirements

Every wiki page must have:
- Clear title
- One-line purpose statement
- Factual content only
- Links to related pages using `[[page-name]]`
- Last-updated date

---

# What Belongs in the Wiki

**Write:**
- Architectural decisions and rejected alternatives
- Non-obvious invariants
- Algorithm explanations with worked examples
- Schema and data model designs
- Debugging discoveries likely to recur
- Scope and naming decisions with rationale

**Never write:**
- Raw logs, stack traces, or conversation transcripts
- Temporary thoughts or in-progress speculation
- Anything derivable from reading the code in under 30 seconds
- Anything the user has not approved

---

# index.md Rules

`wiki/index.md` must:
- Link to every page in the wiki with a one-line description
- Reflect current implementation status
- Be updated in the same action as any page creation, rename, or deletion
- Remain traversable by reasoning alone — no dead links, no missing pages

---

# log.md Format

```
## YYYY-MM-DD
- CREATED [path] — reason
- UPDATED [path] — reason
- REMOVED [path] — reason
```

Example:
```
## 2026-05-17
- CREATED architecture/balance-calculation.md — document net balance algorithm before implementation
- UPDATED wiki/index.md — added balance-calculation entry
```

---

# Knowledge Hierarchy

When sources conflict, this order decides:

1. Raw source code
2. Official spec (`spec-sheet.md`)
3. Tests and runtime behavior
4. Wiki pages

The wiki reflects reality. It does not define it. This hierarchy resolves implementation facts,
not execution permission; the run-time approval gate above controls project procedures.

---

# Source Folder Structure — STRICT, NO EXCEPTIONS

All file and folder names must be **kebab-case**. No exceptions.

```
src/
├── app/
│   ├── router/          ← route definitions
│   ├── providers/       ← React context providers
│   └── layouts/         ← structural layout wrappers (e.g. app-shell/)
│
├── assets/
│   ├── images/
│   ├── fonts/
│   └── svgs/
│
├── shared/              ← anything used by 2+ features
│   ├── ui/              ← each component in its own folder: button/button.tsx + button.types.ts
│   ├── hooks/           ← shared custom hooks
│   ├── utils/           ← shared utility functions
│   ├── configs/         ← store config, logger, etc.
│   └── constants/
│
├── features/            ← one folder per domain feature
│   └── <feature>/
│       ├── components/  ← each component in its own folder with index.tsx
│       ├── hooks/       ← hooks used only by this feature
│       ├── store/       ← index.ts + helper-functions.ts (only if helpers needed)
│       ├── types/       ← <feature>.types.ts
│       └── utils/       ← feature-local utilities (if needed)
│
├── App.tsx
├── main.tsx
└── index.css
```

**Rules:**
- Non-shared hooks, store slices, types, and utils belong inside their `features/<feature>/` folder
- Shared UI components each get their own subfolder inside `shared/ui/`
- Never place a file at a level that skips this hierarchy (e.g. no loose files in `features/` root)
- No `api/` folders — this app is fully offline; use `store/` for all data operations
- No `pages/` folder — routes in `app/router/` reference feature components directly; never create thin page wrappers

---

# Code Style — STRICT, NO EXCEPTIONS

Formatting is enforced by Prettier (`.prettierrc.json`) and ESLint (`eslint.config.js`).
Use `pnpm format` to fix formatting and `pnpm lint:fix` to auto-fix lint issues; both are quick checks.
The rules below are the canonical statement of intent; the tooling is how it's enforced.

## Formatting (Prettier-enforced)
- **Semicolons:** required.
- **Strings:** double quotes (`"INR"`), single allowed only to avoid escaping. JSX attributes use double quotes.
- **Indentation:** 2 spaces.
- **Trailing commas:** on every multiline list/object/param set.
- **Arrow params:** always parenthesised — `(d) => ...`, not `d => ...`.
- **Line width:** 100 columns.

## Imports
- **Always use the `@/` alias** for cross-folder imports — never relative parent paths (`../`). Sibling `./` imports are fine. (ESLint-enforced.)
- **Type-only imports use `import type`** — `import type { Group } from "@/shared/types/domain.types"`. (ESLint-enforced, auto-fixable.)
- **Import order is grouped and alphabetised** (ESLint-enforced via `simple-import-sort`, auto-fixable with `pnpm lint:fix`). Groups appear in this order, each separated by **one blank line**, each sorted alphabetically within:
  1. **Packages** — node builtins and external modules (`react`, `react-router-dom`, `zustand`, …)
  2. **Components** — `@/` paths under a `components/` directory
  3. **Store / logic** — `@/` store, configs, hooks, utils, helpers
  4. **Types & constants** — `@/` `types`/`constants` (including type files colocated under `components/`)

  ```ts
  import { useState } from "react";
  import { useNavigate } from "react-router-dom";

  import StepIdentity from "@/features/onboarding/components/setup-flow/step-identity";
  import PortalContainer from "@/shared/components/portal/portal-container";

  import { useStore } from "@/shared/configs/store";

  import type { SetupData } from "@/features/onboarding/components/setup-flow/types";
  import { PERSON_EMOJIS } from "@/shared/constants/emojis";
  ```

## Components
- One component per folder as `index.tsx`. Arrow-function components: `const Foo = (props) => { ... }`.
- **Components use `export default`** at the bottom of the file. Everything else (stores, hooks, utils, types, constants) uses **named exports**.
- **Props are typed with a local `interface PropsType`** declared above the component.
- **No inline multi-statement callbacks in JSX.** Extract any handler with a body into a named `handleX` function above the `return`; pass it by reference (`onToggle={handleToggleCategory}`). Trivial one-expression callbacks (`onNext={() => setStep("next")}`) may stay inline.

## Types
- Domain/data shapes are `interface` (see `shared/types/domain.types.ts`). Use `type` for unions, aliases, and form-value shapes (`type FormValues = z.infer<typeof schema>`).
- Constants are `SCREAMING_SNAKE_CASE` (`PERSON_EMOJIS`, `MASTER_CATEGORIES`).

## Forms
- All forms use **react-hook-form + Zod** via `zodResolver`, wrapped in `FormProvider`, with the shared `Input` / `EmojiPicker` field components. Do not hand-roll controlled inputs or ad-hoc validation.

## Store (Zustand)
- Mutations are `async` thunks: write to Dexie (`db`) first, then optimistically update state via `set(...)`, then return the created/updated entity.
- IDs are generated with `uuid()`. Never derive IDs from user input.

---

# Compression

Wiki pages are compiled cognition — not transcripts, not dumps.

- Summarize, abstract, synthesize
- One canonical page per concept — no synonym pages
- Expand existing pages before creating new ones
- Fewer high-quality pages beat many shallow ones
