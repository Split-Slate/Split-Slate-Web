(() => {
  "use strict";

  // Same accounting rules as the app: integer hundredths, exact BigInt ratios, and
  // largest-remainder rounding. Equal remainders go to whoever was added first.
  const quick = (window.SplitSlateQuick ||= {});
  const MAX_AMOUNT = 99_999_999_999;
  const RATIO_SCALE = 1_000_000n;
  const FULL_PERCENT = 100n * RATIO_SCALE;

  const parseMoney = (text, signed = false) => {
    let value = String(text).trim();
    // Accept 1,200 and 1,20,000, but never read a decimal comma such as 12,50 as 1250.
    if (/^-?\d{1,3}(?:,\d{2,3})*,\d{3}(?:\.\d+)?$/u.test(value)) value = value.replaceAll(",", "");
    if (!(signed ? /^-?\d+(?:\.\d+)?$/u : /^\d+(?:\.\d+)?$/u).test(value)) {
      throw new Error("Enter amounts as numbers, like 1200 or 49.50.");
    }
    const [whole, fraction = ""] = value.replace("-", "").split(".");
    if (fraction.length > 2) throw new Error("Use at most 2 decimal places.");
    const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
    if (amount > MAX_AMOUNT) throw new Error("That amount is too large for Quick Split.");
    return value.startsWith("-") ? -amount : amount;
  };

  const parseRatio = (text) => {
    const value = String(text).trim();
    if (!/^\d{1,9}(?:\.\d{1,6})?$/u.test(value)) {
      throw new Error("Use positive numbers with at most 6 decimal places.");
    }
    const [whole, fraction = ""] = value.split(".");
    return BigInt(whole) * RATIO_SCALE + BigInt(fraction.padEnd(6, "0"));
  };

  const sum = (values) => values.reduce((total, value) => total + value, 0n);

  const allocate = (ids, numerators, denominator) => {
    if (numerators.some((value) => value < 0n)) {
      throw new Error("An adjustment makes someone’s share negative.");
    }
    const rows = numerators.map((value, index) => ({
      id: ids[index],
      index,
      amount: value / denominator,
      remainder: value % denominator,
    }));
    const left = Number(sum(numerators) / denominator - sum(rows.map((row) => row.amount)));
    [...rows]
      .sort((a, b) =>
        a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1,
      )
      .slice(0, left)
      .forEach((row) => {
        row.amount += 1n;
      });
    return rows.map(({ id, amount }) => ({ id, amount: Number(amount) }));
  };

  const assignAmounts = (total, ids, values, format) => {
    const entered = ids.map((id) => (values[id]?.trim() ? parseMoney(values[id]) : null));
    const left = total - entered.reduce((assigned, value) => assigned + (value ?? 0), 0);
    const blanks = ids.filter((_, index) => entered[index] === null);
    if (left < 0) throw new Error(`${format(-left)} over the total.`);
    if (left > 0 && !blanks.length) throw new Error(`${format(left)} left to assign.`);
    const rest = blanks.length
      ? allocate(
          blanks,
          blanks.map(() => BigInt(left)),
          BigInt(blanks.length),
        )
      : [];
    return ids.map((id, index) => ({
      id,
      amount: entered[index] ?? rest.find((row) => row.id === id).amount,
    }));
  };

  const splitTotal = (total, type, ids, values, format) => {
    const amount = BigInt(total);
    const count = BigInt(ids.length);
    if (type === "amount") return assignAmounts(total, ids, values, format);
    if (type === "shares") {
      const ratios = ids.map((id) => parseRatio(values[id]?.trim() || "1"));
      if (ratios.some((ratio) => ratio === 0n)) throw new Error("Shares must be more than 0.");
      return allocate(
        ids,
        ratios.map((ratio) => amount * ratio),
        sum(ratios),
      );
    }
    if (type === "percentage") {
      const entered = ids.map((id) => (values[id]?.trim() ? parseRatio(values[id]) : null));
      const left = FULL_PERCENT - sum(entered.map((ratio) => ratio ?? 0n));
      const blanks = BigInt(entered.filter((ratio) => ratio === null).length);
      if (left < 0n) throw new Error(`${Number(-left) / 1e6}% over 100%.`);
      if (left > 0n && !blanks) throw new Error(`${Number(left) / 1e6}% left to assign.`);
      // Scale by the blank count so the leftover percentage is divided exactly.
      const scale = blanks || 1n;
      return allocate(
        ids,
        entered.map((ratio) => amount * (ratio === null ? left : ratio * scale)),
        FULL_PERCENT * scale,
      );
    }
    if (type === "adjustment") {
      const changes = ids.map((id) => BigInt(parseMoney(values[id]?.trim() || "0", true)));
      const base = amount - sum(changes);
      return allocate(
        ids,
        changes.map((change) => base + change * count),
        count,
      );
    }
    return allocate(
      ids,
      ids.map(() => amount),
      count,
    );
  };

  const calculateExpense = (expense, format) => {
    if (!expense.amount.trim()) throw new Error("Enter the amount.");
    const total = parseMoney(expense.amount);
    if (total <= 0) throw new Error("The amount must be more than 0.");
    if (!expense.payers.length) throw new Error("Choose who paid.");
    if (!expense.participants.length) throw new Error("Choose who shares this expense.");
    let paid;
    try {
      paid = expense.multiplePayers
        ? assignAmounts(total, expense.payers, expense.payerValues, format)
        : [{ id: expense.payers[0], amount: total }];
    } catch (error) {
      throw new Error(`Paid by: ${error.message}`, { cause: error });
    }
    const owes = splitTotal(
      total,
      expense.splitType,
      expense.participants,
      expense.splitValues,
      format,
    );
    return { total, paid, owes };
  };

  // Match the largest remaining balances each time, as the app does.
  const suggestTransfers = (rows) => {
    const toQueue = (sign) =>
      rows
        .map((row, index) => ({ id: row.id, index, amount: row.net * sign }))
        .filter((row) => row.amount > 0);
    const creditors = toQueue(1);
    const debtors = toQueue(-1);
    const compare = (a, b) => b.amount - a.amount || a.index - b.index;
    const transfers = [];
    while (creditors.length && debtors.length) {
      creditors.sort(compare);
      debtors.sort(compare);
      const amount = Math.min(creditors[0].amount, debtors[0].amount);
      transfers.push({ from: debtors[0].id, to: creditors[0].id, amount });
      creditors[0].amount -= amount;
      debtors[0].amount -= amount;
      if (!creditors[0].amount) creditors.shift();
      if (!debtors[0].amount) debtors.shift();
    }
    return transfers;
  };

  const summarize = (members, expenses, format) => {
    const rows = members.map(({ id }) => ({ id, paid: 0, share: 0, net: 0 }));
    const byId = new Map(rows.map((row) => [row.id, row]));
    const categories = new Map();
    let total = 0;
    expenses.forEach((expense) => {
      const result = calculateExpense(expense, format);
      total += result.total;
      result.paid.forEach(({ id, amount }) => (byId.get(id).paid += amount));
      result.owes.forEach(({ id, amount }) => (byId.get(id).share += amount));
      const category = expense.category || "Uncategorised";
      categories.set(category, (categories.get(category) ?? 0) + result.total);
    });
    rows.forEach((row) => {
      row.net = row.paid - row.share;
    });
    return {
      total,
      rows,
      transfers: suggestTransfers(rows),
      categories: [...categories].sort((a, b) => b[1] - a[1]),
    };
  };

  Object.assign(quick, { calculateExpense, summarize });
})();
