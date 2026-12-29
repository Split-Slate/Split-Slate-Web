(() => {
  "use strict";

  const quick = (window.SplitSlateQuick ||= {});
  const APP_URL = "https://split-slate.netlify.app/";
  const MAX_MEMBERS = 20;
  const MAX_EXPENSES = 20;
  const MAX_NAME_LENGTH = 24;
  const CURRENCIES = [
    ["INR", "Indian Rupee"],
    ["USD", "US Dollar"],
    ["EUR", "Euro"],
    ["GBP", "British Pound"],
    ["AED", "UAE Dirham"],
    ["AUD", "Australian Dollar"],
    ["CAD", "Canadian Dollar"],
    ["SGD", "Singapore Dollar"],
    ["THB", "Thai Baht"],
    ["LKR", "Sri Lankan Rupee"],
    ["NPR", "Nepalese Rupee"],
    ["BDT", "Bangladeshi Taka"],
  ];
  const CATEGORIES = [
    "Food & Drinks",
    "Groceries",
    "Transport",
    "Travel",
    "Accommodation",
    "Entertainment",
    "Shopping",
    "Utilities",
    "Health",
    "Others",
  ];
  const SPLIT_TYPES = [
    ["equal", "Equal", ""],
    ["amount", "Unequal", "Enter exact amounts. Blank boxes share what’s left."],
    ["shares", "Shares", "Someone with 2 shares pays twice as much as someone with 1."],
    ["percentage", "%", "Enter percentages. Blank boxes share what’s left."],
    ["adjustment", "Adjust", "Start equal, then add or subtract, like 100 or -50."],
  ];
  const VALUE_PLACEHOLDERS = { amount: "Rest", shares: "1", percentage: "Rest", adjustment: "0" };

  // Text always goes through append(), so names and expense titles are never parsed as HTML.
  const h = (tag, props, ...children) => {
    const element = document.createElement(tag);
    element.append(...children.flat().filter((child) => child !== null && child !== false));
    Object.entries(props ?? {}).forEach(([key, value]) => {
      if (key.startsWith("on")) element.addEventListener(key.slice(2), value);
      else if (["checked", "disabled", "hidden", "value"].includes(key)) element[key] = value;
      else if (value !== null && value !== false) element.setAttribute(key, String(value));
    });
    return element;
  };

  // Icons come from the page's shared symbol library.
  const icon = (name) => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    use.setAttribute("href", `#${name}`);
    svg.append(use);
    return svg;
  };

  const createDraft = (members) => ({
    id: null,
    name: "",
    amount: "",
    category: "",
    multiplePayers: false,
    payers: [],
    payerValues: {},
    showSplitTypes: false,
    splitType: "equal",
    participants: members.map((member) => member.id),
    splitValues: {},
  });

  const createState = () => ({
    currency: "INR",
    nextId: 1,
    members: [],
    expenses: [],
    draft: createDraft([]),
  });

  const createExample = () => {
    const members = ["Maya", "Dev", "Leo"].map((name, index) => ({ id: `m${index + 1}`, name }));
    const expense = (id, name, amount, category, changes) => ({
      ...createDraft(members),
      id,
      name,
      amount,
      category,
      ...changes,
    });
    return {
      ...createState(),
      nextId: 7,
      members,
      expenses: [
        expense("e4", "Beach stay", "6000", "Accommodation", {
          multiplePayers: true,
          payers: ["m1", "m2"],
          payerValues: { m1: "4000", m2: "2000" },
        }),
        expense("e5", "Dinner", "1200", "Food & Drinks", { payers: ["m3"] }),
        expense("e6", "Taxi", "450", "Transport", {
          payers: ["m2"],
          participants: ["m1", "m2"],
        }),
      ],
      draft: createDraft(members),
    };
  };

  const createFormatter = (currency) => {
    const locale = currency === "INR" ? "en-IN" : "en";
    const [whole, exact] = [0, 2].map(
      (digits) =>
        new Intl.NumberFormat(locale, {
          style: "currency",
          currency,
          minimumFractionDigits: digits,
          maximumFractionDigits: digits,
        }),
    );
    return (amount) => (amount % 100 ? exact : whole).format(amount / 100);
  };

  // Session data can be stale or edited; anything that does not add up is ignored.
  const readSaved = () => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(quick.storageKey));
      const ids = new Set(saved.members.map((member) => member.id));
      const isExpense = (expense) =>
        ["name", "amount", "category"].every((key) => typeof expense[key] === "string") &&
        SPLIT_TYPES.some(([type]) => type === expense.splitType) &&
        [...expense.payers, ...expense.participants].every((id) => ids.has(id)) &&
        typeof expense.payerValues === "object" &&
        typeof expense.splitValues === "object";
      if (
        !CURRENCIES.some(([code]) => code === saved.currency) ||
        !Number.isSafeInteger(saved.nextId) ||
        saved.members.length > MAX_MEMBERS ||
        saved.expenses.length > MAX_EXPENSES ||
        !saved.members.every((member) => typeof member.name === "string") ||
        ![...saved.expenses, saved.draft].every(isExpense)
      ) {
        return null;
      }
      quick.summarize(saved.members, saved.expenses, createFormatter(saved.currency));
      return saved;
    } catch {
      return null;
    }
  };

  const mount = (host, { names = "", example = false, restore = false } = {}) => {
    let state = (restore && readSaved()) || (example ? createExample() : createState());
    let format = createFormatter(state.currency);
    let undoState = null;
    let editingMemberId = null;
    let noticeTimer = 0;
    let copyTimer = 0;
    let updatePreview = () => {};

    const siteName =
      window.location.protocol === "https:" ? window.location.host : new URL(APP_URL).host;
    const people = h("section", { class: "qs-panel", "aria-labelledby": "qs-people-title" });
    const expenseForm = h("section", { class: "qs-panel", "aria-labelledby": "qs-form-title" });
    const expenseList = h("section", { class: "qs-panel", "aria-labelledby": "qs-list-title" });
    const result = h("section", { class: "qs-result", "aria-label": "Who pays whom" });
    const noticeText = h("span", { role: "status" });
    const undoButton = h("button", { type: "button", class: "qs-link", hidden: true }, "Undo");
    const notice = h("div", { class: "qs-notice is-empty" }, noticeText, undoButton);
    const dialogBody = h("div", { class: "qs-dialog-body" });
    const dialog = h("dialog", { class: "qs-dialog", "aria-label": "Result for a screenshot" });

    const memberName = (id) => state.members.find((member) => member.id === id).name;
    const createId = (prefix) => `${prefix}${state.nextId++}`;
    const expenseTitle = (expense) => expense.name.trim() || expense.category || "Expense";

    const save = () => {
      try {
        const isEmpty = !state.members.length && !state.expenses.length;
        if (isEmpty) sessionStorage.removeItem(quick.storageKey);
        else sessionStorage.setItem(quick.storageKey, JSON.stringify(state));
      } catch {
        // Quick Split still works when storage is blocked; it just won't survive a refresh.
      }
    };

    const showNotice = (text, canUndo = false) => {
      if (!canUndo) undoState = null;
      noticeText.textContent = text;
      undoButton.hidden = !canUndo;
      notice.classList.toggle("is-empty", !text);
      window.clearTimeout(noticeTimer);
      // Messages without Undo can be longer, so they get more reading time.
      if (text) noticeTimer = window.setTimeout(showNotice, canUndo ? 3000 : 8000, "");
    };

    // Rebuild one panel while keeping keyboard focus on the same control.
    const fill = (panel, ...children) => {
      const key = panel.contains(document.activeElement)
        ? document.activeElement.getAttribute("data-key")
        : null;
      panel.replaceChildren(...children.flat().filter(Boolean));
      if (key) panel.querySelector(`[data-key="${key}"]`)?.focus({ preventScroll: true });
    };

    const focusKey = (panel, key) => panel.querySelector(`[data-key="${key}"]`)?.focus();

    const appLink = (text) =>
      h(
        "a",
        { class: "qs-link", href: APP_URL, target: "_blank", rel: "noopener noreferrer" },
        text,
      );

    const limitNote = (text) =>
      h(
        "p",
        { class: "qs-hint" },
        `${text} The demo stops here. `,
        appLink("The app has no limit."),
      );

    const addNames = (text) => {
      const skipped = [];
      const added = [];
      text
        .split(/[,;\n]+/u)
        .map((name) => name.trim().replace(/\s+/gu, " ").slice(0, MAX_NAME_LENGTH).trim())
        .filter(Boolean)
        .forEach((name) => {
          const isTaken = state.members.some(
            (member) => member.name.toLowerCase() === name.toLowerCase(),
          );
          if (isTaken || state.members.length >= MAX_MEMBERS) {
            skipped.push(name);
            return;
          }
          const includesEveryone = state.draft.participants.length === state.members.length;
          const member = { id: createId("m"), name };
          state.members.push(member);
          if (includesEveryone && !state.draft.id) state.draft.participants.push(member.id);
          added.push(name);
        });
      const messages = [];
      if (skipped.length) {
        messages.push(
          `Not added: ${skipped.join(", ")}. Names must be different, with up to ${MAX_MEMBERS} people.`,
        );
      }
      if (added.length && state.expenses.length) {
        messages.push(`Earlier expenses don’t include ${added.join(", ")}. Edit them if needed.`);
      }
      showNotice(messages.join(" "));
    };

    const renameMember = (id, text) => {
      const name = text.trim().replace(/\s+/gu, " ").slice(0, MAX_NAME_LENGTH).trim();
      const isTaken = state.members.some(
        (member) => member.id !== id && member.name.toLowerCase() === name.toLowerCase(),
      );
      if (!name || isTaken) {
        showNotice(name ? `${name} is already here.` : "Enter a name.");
        return false;
      }
      state.members.find((member) => member.id === id).name = name;
      showNotice("");
      return true;
    };

    const handlePeopleSubmit = (event) => {
      event.preventDefault();
      const input = event.currentTarget.querySelector("input");
      if (editingMemberId) {
        if (!renameMember(editingMemberId, input.value)) return;
        editingMemberId = null;
      } else {
        addNames(input.value);
      }
      renderAll();
      focusKey(people, "person");
    };

    const handleRemoveMember = (id) => {
      const count = state.expenses.filter((expense) =>
        [...expense.payers, ...expense.participants].includes(id),
      ).length;
      if (count) {
        showNotice(
          `${memberName(id)} is in ${count === 1 ? "1 expense" : `${count} expenses`}. Take them out of ${count === 1 ? "it" : "those"} first.`,
        );
        return;
      }
      state.members = state.members.filter((member) => member.id !== id);
      state.draft.participants = state.draft.participants.filter((item) => item !== id);
      state.draft.payers = state.draft.payers.filter((item) => item !== id);
      if (editingMemberId === id) editingMemberId = null;
      showNotice("");
      renderAll();
      focusKey(people, "person");
    };

    const renderPeople = () => {
      const isFull = state.members.length >= MAX_MEMBERS && !editingMemberId;
      const handleRename = (id) => {
        editingMemberId = id;
        renderPeople();
        const input = people.querySelector('[data-key="person"]');
        input.focus();
        input.select();
      };
      const handleCurrency = (event) => {
        state.currency = event.currentTarget.value;
        format = createFormatter(state.currency);
        renderAll();
      };
      fill(
        people,
        h(
          "div",
          { class: "qs-panel-heading" },
          h("h3", { id: "qs-people-title" }, "People"),
          h("span", { class: "qs-count" }, `${state.members.length}/${MAX_MEMBERS}`),
          h(
            "label",
            { class: "qs-currency" },
            h("span", { class: "sr-only" }, "Currency"),
            h(
              "select",
              { "data-key": "currency", value: state.currency, onchange: handleCurrency },
              CURRENCIES.map(([code, name]) => h("option", { value: code }, `${code} · ${name}`)),
            ),
          ),
        ),
        state.members.length > 0 &&
          h(
            "ul",
            { class: "qs-chips" },
            state.members.map(({ id, name }) =>
              h(
                "li",
                {},
                h(
                  "button",
                  {
                    type: "button",
                    "aria-label": `Rename ${name}`,
                    onclick: () => handleRename(id),
                  },
                  name,
                ),
                h(
                  "button",
                  {
                    type: "button",
                    class: "qs-remove",
                    "aria-label": `Remove ${name}`,
                    onclick: () => handleRemoveMember(id),
                  },
                  "×",
                ),
              ),
            ),
          ),
        isFull
          ? limitNote(`That’s all ${MAX_MEMBERS} people.`)
          : h(
              "form",
              { class: "qs-inline", novalidate: "", onsubmit: handlePeopleSubmit },
              h("input", {
                "data-key": "person",
                "aria-label": editingMemberId ? "New name" : "Add people",
                autocomplete: "off",
                placeholder: "Add names, separated by commas",
                value: editingMemberId ? memberName(editingMemberId) : "",
              }),
              h(
                "button",
                { type: "submit", class: "qs-button qs-button-quiet" },
                editingMemberId ? "Rename" : "Add",
              ),
            ),
        state.members.length === 1 &&
          h("p", { class: "qs-hint" }, "Add at least one more person to split with."),
      );
    };

    const handleExpenseSubmit = (event) => {
      event.preventDefault();
      const { draft } = state;
      try {
        quick.calculateExpense(draft, format);
      } catch (error) {
        const errorText = expenseForm.querySelector(".qs-error");
        errorText.textContent = error.message;
        errorText.hidden = false;
        return;
      }
      const expense = { ...draft, id: draft.id ?? createId("e") };
      state.expenses = draft.id
        ? state.expenses.map((item) => (item.id === draft.id ? expense : item))
        : [...state.expenses, expense];
      state.draft = createDraft(state.members);
      showNotice(`${expenseTitle(expense)} ${draft.id ? "updated" : "added"}.`);
      renderAll();
      focusKey(expenseForm, "name");
    };

    const toggleId = (ids, id) => {
      const next = ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
      // Keep everyone in the order they were added, so rounding never depends on click order.
      return state.members.map((member) => member.id).filter((item) => next.includes(item));
    };

    const renderExpenseForm = () => {
      const { draft } = state;
      if (state.members.length < 2) {
        updatePreview = () => {};
        fill(expenseForm);
        expenseForm.hidden = true;
        return;
      }
      expenseForm.hidden = false;
      if (state.expenses.length >= MAX_EXPENSES && !draft.id) {
        updatePreview = () => {};
        fill(
          expenseForm,
          h("h3", { id: "qs-form-title" }, "Add an expense"),
          limitNote(`That’s all ${MAX_EXPENSES} expenses.`),
        );
        return;
      }

      const hint = h("p", { class: "qs-hint", id: "qs-split-hint" });
      const error = h("p", { class: "qs-error", role: "alert", hidden: true });
      const shareLabels = new Map();
      const payerLabels = new Map();
      const splitHint = SPLIT_TYPES.find(([type]) => type === draft.splitType)[2];

      updatePreview = () => {
        save();
        error.hidden = true;
        let preview = null;
        let message = splitHint;
        try {
          preview = quick.calculateExpense(
            // Shares can be previewed before anyone has chosen who paid.
            draft.payers.length
              ? draft
              : { ...draft, multiplePayers: false, payers: [state.members[0].id] },
            format,
          );
          if (draft.splitType === "equal") {
            message = `${format(preview.owes.at(-1).amount)} each${
              preview.owes[0].amount === preview.owes.at(-1).amount ? "" : ", give or take 0.01"
            }`;
          }
        } catch (failure) {
          if (draft.amount.trim()) message = failure.message;
        }
        hint.textContent = message;
        shareLabels.forEach((label, id) => {
          const row = preview?.owes.find((item) => item.id === id);
          label.textContent = row ? format(row.amount) : "";
        });
        payerLabels.forEach((label, id) => {
          const row = preview?.paid.find((item) => item.id === id);
          label.textContent = row && draft.payers.includes(id) ? format(row.amount) : "";
        });
      };

      const change = (changes) => {
        Object.assign(draft, changes);
        renderExpenseForm();
      };
      const handleText = (key) => (event) => {
        draft[key] = event.currentTarget.value;
        updatePreview();
      };
      const handlePayer = (event) => {
        const { value } = event.currentTarget;
        if (value === "multiple") change({ multiplePayers: true, payers: [], payerValues: {} });
        else change({ payers: value ? [value] : [] });
      };
      const handleSinglePayer = () => {
        change({ multiplePayers: false, payers: draft.payers.slice(0, 1), payerValues: {} });
      };
      const handleEveryone = () => {
        const isEveryone = draft.participants.length === state.members.length;
        change({ participants: isEveryone ? [] : state.members.map((member) => member.id) });
      };
      const handleCancel = () => {
        state.draft = createDraft(state.members);
        renderAll();
        focusKey(expenseForm, "name");
      };

      // One selectable row per person, shared by the payer and participant lists.
      const memberRow = ({ id, name }, { key, values, labels, placeholder, label, signed }) => {
        const isSelected = draft[key].includes(id);
        const amountLabel = labels && h("span", { class: "qs-row-amount" });
        if (labels) labels.set(id, amountLabel);
        return h(
          "li",
          {},
          h(
            "label",
            { class: "qs-check" },
            h("input", {
              type: "checkbox",
              "data-key": `${key}-${id}`,
              checked: isSelected,
              onchange: () => change({ [key]: toggleId(draft[key], id) }),
            }),
            h("span", {}, name),
          ),
          values &&
            isSelected &&
            h("input", {
              "data-key": `${values}-${id}`,
              "aria-label": `${label} for ${name}`,
              autocomplete: "off",
              // iPhone decimal keypads have no minus key.
              inputmode: signed ? "text" : "decimal",
              placeholder,
              value: draft[values][id] ?? "",
              oninput: (event) => {
                draft[values][id] = event.currentTarget.value;
                updatePreview();
              },
            }),
          amountLabel,
        );
      };

      const isEqual = draft.splitType === "equal";
      const typeLabel = SPLIT_TYPES.find(([type]) => type === draft.splitType)[1];
      fill(
        expenseForm,
        h(
          "form",
          { novalidate: "", onsubmit: handleExpenseSubmit },
          h("h3", { id: "qs-form-title" }, draft.id ? "Edit expense" : "Add an expense"),
          h(
            "div",
            { class: "qs-fields" },
            h(
              "label",
              { class: "qs-field" },
              "What for?",
              h("input", {
                "data-key": "name",
                autocomplete: "off",
                maxlength: 40,
                placeholder: "Dinner",
                value: draft.name,
                oninput: handleText("name"),
              }),
            ),
            h(
              "label",
              { class: "qs-field" },
              `Amount (${state.currency})`,
              h("input", {
                "data-key": "amount",
                autocomplete: "off",
                inputmode: "decimal",
                placeholder: "0",
                value: draft.amount,
                oninput: handleText("amount"),
              }),
            ),
            !draft.multiplePayers &&
              h(
                "label",
                { class: "qs-field" },
                "Who paid?",
                h(
                  "select",
                  { "data-key": "payer", value: draft.payers[0] ?? "", onchange: handlePayer },
                  h("option", { value: "" }, "Choose"),
                  state.members.map(({ id, name }) => h("option", { value: id }, name)),
                  h("option", { value: "multiple" }, "More than one person…"),
                ),
              ),
            h(
              "label",
              { class: "qs-field" },
              "Category (optional)",
              h(
                "select",
                { "data-key": "category", value: draft.category, onchange: handleText("category") },
                h("option", { value: "" }, "None"),
                CATEGORIES.map((category) => h("option", { value: category }, category)),
              ),
            ),
          ),
          draft.multiplePayers &&
            h(
              "fieldset",
              { class: "qs-group" },
              h("legend", {}, "Who paid, and how much?"),
              h(
                "ul",
                { class: "qs-rows" },
                state.members.map((member) =>
                  memberRow(member, {
                    key: "payers",
                    values: "payerValues",
                    labels: payerLabels,
                    placeholder: "Rest",
                    label: "Amount paid",
                  }),
                ),
              ),
              h(
                "button",
                {
                  type: "button",
                  class: "qs-link",
                  "data-key": "payer",
                  onclick: handleSinglePayer,
                },
                "Only one person paid",
              ),
            ),
          h(
            "fieldset",
            { class: "qs-group", "aria-describedby": "qs-split-hint" },
            h("legend", {}, "Split between"),
            h(
              "div",
              { class: "qs-group-actions" },
              h(
                "button",
                { type: "button", class: "qs-link", "data-key": "all", onclick: handleEveryone },
                draft.participants.length === state.members.length ? "Clear all" : "Select all",
              ),
              !draft.showSplitTypes &&
                h(
                  "button",
                  {
                    type: "button",
                    class: "qs-link",
                    "data-key": "type-equal",
                    onclick: () => change({ showSplitTypes: true }),
                  },
                  "Split differently",
                ),
            ),
            draft.showSplitTypes &&
              h(
                "div",
                { class: "qs-types", role: "group", "aria-label": "Split method" },
                SPLIT_TYPES.map(([type, label]) =>
                  h(
                    "button",
                    {
                      type: "button",
                      "data-key": `type-${type}`,
                      "aria-label": type === "percentage" ? "Percentage" : null,
                      "aria-pressed": draft.splitType === type,
                      onclick: () => {
                        if (type !== draft.splitType) change({ splitType: type, splitValues: {} });
                      },
                    },
                    label,
                  ),
                ),
              ),
            h(
              "ul",
              { class: isEqual ? "qs-rows qs-rows-equal" : "qs-rows" },
              state.members.map((member) =>
                memberRow(member, {
                  key: "participants",
                  values: isEqual ? null : "splitValues",
                  labels: isEqual ? null : shareLabels,
                  placeholder: VALUE_PLACEHOLDERS[draft.splitType],
                  label: typeLabel === "%" ? "Percentage" : typeLabel,
                  signed: draft.splitType === "adjustment",
                }),
              ),
            ),
            hint,
          ),
          error,
          h(
            "div",
            { class: "qs-form-actions" },
            h(
              "button",
              { type: "submit", class: "qs-button", "data-key": "submit" },
              draft.id ? "Save changes" : "Add expense",
            ),
            draft.id &&
              h("button", { type: "button", class: "qs-link", onclick: handleCancel }, "Cancel"),
          ),
        ),
      );
      updatePreview();
    };

    const undoable = (text) => {
      undoState = structuredClone(state);
      showNotice(text, true);
    };

    const handleEditExpense = (expense) => {
      state.draft = structuredClone(expense);
      showNotice("");
      renderAll();
      expenseForm.scrollIntoView({ block: "nearest" });
      focusKey(expenseForm, "name");
    };

    const handleRemoveExpense = (expense) => {
      undoable(`${expenseTitle(expense)} removed.`);
      state.expenses = state.expenses.filter((item) => item.id !== expense.id);
      if (state.draft.id === expense.id) state.draft = createDraft(state.members);
      renderAll();
      undoButton.focus();
    };

    const handleClear = () => {
      undoable("Cleared.");
      state = { ...createState(), currency: state.currency };
      editingMemberId = null;
      renderAll();
      undoButton.focus();
    };

    const handleUndo = () => {
      state = undoState;
      format = createFormatter(state.currency);
      showNotice("");
      renderAll();
      if (state.expenses.length) focusKey(expenseList, "list");
      else focusKey(people, "person");
    };

    const describePayers = (expense) =>
      expense.payers.length > 2
        ? `${expense.payers.length} people`
        : expense.payers.map(memberName).join(" & ");

    const describeSplit = (expense) => {
      const isEveryone = expense.participants.length === state.members.length;
      const between = isEveryone
        ? "everyone"
        : expense.participants.length > 3
          ? `${expense.participants.length} people`
          : expense.participants.map(memberName).join(", ");
      const type = SPLIT_TYPES.find(([value]) => value === expense.splitType)[1];
      return `${between}${expense.splitType === "equal" ? "" : ` (${type})`}`;
    };

    const renderExpenseList = () => {
      expenseList.hidden = !state.expenses.length;
      fill(
        expenseList,
        h(
          "div",
          { class: "qs-panel-heading" },
          h("h3", { id: "qs-list-title", tabindex: "-1", "data-key": "list" }, "Expenses"),
          h("span", { class: "qs-count" }, `${state.expenses.length}/${MAX_EXPENSES}`),
        ),
        h(
          "ul",
          { class: "qs-expenses" },
          state.expenses.map((expense) => {
            const title = expenseTitle(expense);
            return h(
              "li",
              { class: expense.id === state.draft.id ? "is-editing" : null },
              h(
                "div",
                {},
                h("strong", {}, title),
                h("span", {}, `${describePayers(expense)} paid · for ${describeSplit(expense)}`),
              ),
              h("strong", {}, format(quick.calculateExpense(expense, format).total)),
              h(
                "div",
                { class: "qs-expense-actions" },
                h(
                  "button",
                  {
                    type: "button",
                    class: "qs-link",
                    "aria-label": `Edit ${title}`,
                    onclick: () => handleEditExpense(expense),
                  },
                  "Edit",
                ),
                h(
                  "button",
                  {
                    type: "button",
                    class: "qs-link",
                    "aria-label": `Remove ${title}`,
                    onclick: () => handleRemoveExpense(expense),
                  },
                  "Remove",
                ),
              ),
            );
          }),
        ),
      );
    };

    const signedAmount = (amount) => `${amount > 0 ? "+" : ""}${format(amount)}`;
    const expenseCount = () =>
      state.expenses.length === 1 ? "1 expense" : `${state.expenses.length} expenses`;

    const createCard = (summary, action = null) =>
      h(
        "div",
        { class: state.members.length > 8 ? "qs-card is-dense" : "qs-card" },
        h(
          "div",
          { class: "qs-card-total" },
          h(
            "div",
            {},
            h("span", {}, `${state.members.length} people · ${expenseCount()}`),
            h("strong", {}, format(summary.total)),
          ),
          action,
        ),
        h("h3", {}, "Who pays whom"),
        summary.transfers.length
          ? h(
              "ul",
              { class: "qs-transfers" },
              summary.transfers.map(({ from, to, amount }) =>
                h(
                  "li",
                  {},
                  h(
                    "span",
                    {},
                    h("b", {}, memberName(from)),
                    h("span", { class: "qs-pays" }, " pays "),
                    h("b", {}, memberName(to)),
                  ),
                  h("strong", {}, format(amount)),
                ),
              ),
            )
          : h("p", { class: "qs-even" }, "Everyone’s even. Nobody owes anything."),
        h("h3", {}, "Balances"),
        h(
          "ul",
          { class: "qs-balances" },
          summary.rows.map(({ id, paid, share, net }) =>
            h(
              "li",
              {},
              h(
                "span",
                {},
                h("b", {}, memberName(id)),
                h("small", {}, `Paid ${format(paid)} · share ${format(share)}`),
              ),
              h(
                "strong",
                { class: net > 0 ? "is-owed" : net < 0 ? "is-owing" : null },
                signedAmount(net),
              ),
            ),
          ),
        ),
        state.expenses.some((expense) => expense.category) && [
          h("h3", {}, "Spent by category"),
          h(
            "ul",
            { class: "qs-categories" },
            summary.categories.map(([name, amount]) =>
              h("li", {}, `${name} `, h("b", {}, format(amount))),
            ),
          ),
        ],
        h("p", { class: "qs-card-brand" }, h("b", {}, "splitslate."), h("span", {}, siteName)),
      );

    const createText = (summary) =>
      [
        `Split of ${format(summary.total)} · ${state.members.length} people`,
        "",
        "Who pays whom",
        ...(summary.transfers.length
          ? summary.transfers.map(
              ({ from, to, amount }) =>
                `• ${memberName(from)} pays ${memberName(to)} ${format(amount)}`,
            )
          : ["Everyone’s even."]),
        "",
        "Expenses",
        ...state.expenses.map(
          (expense) =>
            `• ${expenseTitle(expense)}: ${format(quick.calculateExpense(expense, format).total)}, paid by ${expense.payers.map(memberName).join(" & ")}, for ${describeSplit(expense)}`,
        ),
        "",
        `Made with Split Slate: https://${siteName}`,
      ].join("\n");

    const copyLabel = () => [icon("copy"), "Copy as text"];

    const handleCopy = async (event, summary) => {
      const button = event.currentTarget;
      try {
        await navigator.clipboard.writeText(createText(summary));
        button.replaceChildren(icon("check"), "Copied");
        window.clearTimeout(copyTimer);
        copyTimer = window.setTimeout(() => button.replaceChildren(...copyLabel()), 2000);
        showNotice("Result copied. Paste it in your group chat.");
      } catch {
        showNotice("Your browser blocked copying. Take a screenshot in full screen instead.");
      }
    };

    const handleFullScreen = (summary) => {
      dialogBody.replaceChildren(createCard(summary));
      dialog.showModal();
    };

    const renderResult = () => {
      if (!state.expenses.length) {
        fill(
          result,
          h(
            "div",
            { class: "qs-card qs-card-empty" },
            h("h3", {}, "Who pays whom"),
            h(
              "p",
              {},
              state.members.length < 2
                ? "Add a couple of people first, then what was spent."
                : "Add an expense and you’ll see who pays whom here.",
            ),
          ),
        );
        return;
      }
      const summary = quick.summarize(state.members, state.expenses, format);
      fill(
        result,
        createCard(
          summary,
          h(
            "button",
            {
              type: "button",
              class: "qs-full-screen",
              "data-key": "full-screen",
              "aria-label": "View result full screen",
              title: "Full screen",
              onclick: () => handleFullScreen(summary),
            },
            icon("full-screen"),
          ),
        ),
        h(
          "button",
          {
            type: "button",
            class: "qs-button qs-copy",
            "data-key": "copy",
            onclick: (event) => handleCopy(event, summary),
          },
          copyLabel(),
        ),
      );
    };

    const clearButton = h(
      "button",
      { type: "button", class: "qs-button qs-button-quiet", onclick: handleClear },
      icon("trash"),
      "Clear everything",
    );
    const toolbar = h(
      "div",
      { class: "qs-toolbar" },
      h("p", {}, "This is a demo. It’s cleared when you close the tab."),
      clearButton,
    );

    function renderAll() {
      save();
      renderPeople();
      renderExpenseForm();
      renderExpenseList();
      renderResult();
      toolbar.hidden = !state.members.length;
    }

    undoButton.addEventListener("click", handleUndo);
    dialog.append(
      dialogBody,
      h(
        "button",
        { type: "button", class: "qs-button qs-dialog-close", onclick: () => dialog.close() },
        "Close",
      ),
    );

    if (names) addNames(names);
    renderAll();
    host.replaceChildren(
      h(
        "div",
        { class: "qs-app" },
        toolbar,
        h("div", { class: "qs-inputs" }, people, expenseForm, expenseList),
        h(
          "div",
          { class: "qs-output" },
          result,
          h(
            "div",
            { class: "qs-footnote" },
            h(
              "p",
              {},
              "That’s the small version. The app has no limit on people, expenses or categories, and it keeps your groups and tracks repayments. It’s free, if you’d like to try it. What you typed here won’t carry over.",
            ),
            h(
              "a",
              {
                class: "qs-button qs-app-button",
                href: APP_URL,
                target: "_blank",
                rel: "noopener noreferrer",
              },
              "See the full app",
            ),
          ),
        ),
      ),
      notice,
      dialog,
    );
    if (names && state.members.length > 1) focusKey(expenseForm, "name");
    else if (names) focusKey(people, "person");
    if (example) focusKey(expenseList, "list");
  };

  quick.mount = mount;
})();
