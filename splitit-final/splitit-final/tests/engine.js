/* ====================================================================
   engine.js  (OWNER: Person 1)
   The money brain of the app. Pure functions: no HTML, no buttons.
   RULE: all money is stored as WHOLE NUMBERS of fils (100 fils = 1 AED).
   Never use decimals for money (0.1 + 0.2 !== 0.3 in JavaScript).

   DATA SHAPES (everyone on the team uses these exactly):
     member  = { id: "m1", name: "Aisha" }
     expense = {
       id: "e1",
       description: "Groceries",
       amountMinor: 9000,            // AED 90.00
       payerId: "m1",
       splitType: "equal" | "exact" | "percent" | "shares",
       participants: [ { memberId: "m1", value: 0 }, ... ]
         // value is ignored for "equal"
         // "exact"  -> value = fils that person owes
         // "percent"-> value = percentage (must total 100)
         // "shares" -> value = number of shares (e.g. 2 means double share)
     }
==================================================================== */
const Engine = (() => {

  /* ---------- Money helpers ---------- */

  // "12.5" -> 1250. Throws for negatives, letters, or 3 decimals.
  function toMinor(input) {
    const s = String(input).trim().replace(/,/g, "");
    if (!/^\d+(\.\d{1,2})?$/.test(s)) {
      throw new Error("Enter a valid amount, like 12.50");
    }
    const [whole, frac = ""] = s.split(".");
    return parseInt(whole, 10) * 100 + parseInt((frac + "00").slice(0, 2), 10);
  }

  // 1250 -> "AED 12.50"
  function formatMinor(minor, currency = "AED") {
    const sign = minor < 0 ? "-" : "";
    const abs = Math.abs(minor);
    const whole = Math.floor(abs / 100);
    const frac = String(abs % 100).padStart(2, "0");
    return sign + currency + " " + whole.toLocaleString("en-US") + "." + frac;
  }

  /* ---------- Splitting a total fairly ----------
     "Largest remainder" method: every fil is accounted for.
     100.00 split 3 ways -> 33.34, 33.33, 33.33 (always adds up exactly). */
  function allocate(total, weights) {
    const sumW = weights.reduce((a, b) => a + b, 0);
    if (!(sumW > 0)) throw new Error("Split weights must add up to more than zero.");
    const raw = weights.map(w => (total * w) / sumW);
    const base = raw.map(Math.floor);
    const left = total - base.reduce((a, b) => a + b, 0);
    const order = raw
      .map((r, i) => ({ i, frac: r - base[i] }))
      .sort((a, b) => b.frac - a.frac || a.i - b.i);   // ties: earlier person first
    for (let k = 0; k < left; k++) base[order[k].i]++;
    return base;
  }

  /* ---------- Validation ---------- */
  function validateExpense(expense, memberIds) {
    const e = expense;
    if (!Number.isInteger(e.amountMinor) || e.amountMinor <= 0) {
      throw new Error("Amount must be greater than zero.");
    }
    if (!memberIds.includes(e.payerId)) {
      throw new Error("The person who paid is not in this group.");
    }
    if (!Array.isArray(e.participants) || e.participants.length === 0) {
      throw new Error("Choose at least one person to split with.");
    }
    const seen = new Set();
    for (const p of e.participants) {
      if (!memberIds.includes(p.memberId)) throw new Error("Someone in this split is not in the group.");
      if (seen.has(p.memberId)) throw new Error("A person appears twice in the same split.");
      seen.add(p.memberId);
    }
    if (!["equal", "exact", "percent", "shares"].includes(e.splitType)) {
      throw new Error("Unknown split type.");
    }
  }

  /* ---------- How much does each participant owe for ONE expense? ----------
     Returns { memberId: owedMinor } and always adds up to amountMinor. */
  function computeShares(expense, memberIds) {
    validateExpense(expense, memberIds);
    const { amountMinor, splitType, participants } = expense;
    const values = participants.map(p => Number(p.value));
    let owed;

    if (splitType === "equal") {
      owed = allocate(amountMinor, participants.map(() => 1));
    } else if (splitType === "shares") {
      if (values.some(v => !(v > 0))) throw new Error("Each share must be more than zero.");
      owed = allocate(amountMinor, values);
    } else if (splitType === "percent") {
      if (values.some(v => v < 0 || Number.isNaN(v))) throw new Error("Percentages cannot be negative.");
      const total = values.reduce((a, b) => a + b, 0);
      if (Math.abs(total - 100) > 0.01) {
        throw new Error("Percentages add up to " + total + "%. They must add up to 100%.");
      }
      owed = allocate(amountMinor, values);
    } else { // exact
      if (values.some(v => !Number.isInteger(v) || v < 0)) throw new Error("Exact amounts must be valid and not negative.");
      const total = values.reduce((a, b) => a + b, 0);
      if (total !== amountMinor) {
        const diff = amountMinor - total;
        throw new Error("Amounts are off by " + formatMinor(Math.abs(diff)) + (diff > 0 ? " (too little)." : " (too much)."));
      }
      owed = values;
    }

    const result = {};
    participants.forEach((p, i) => { result[p.memberId] = owed[i]; });
    return result;
  }

  /* ---------- Net balance for everyone ----------
     positive = the group owes this person, negative = this person owes the group. */
  function computeBalances(members, expenses) {
    const ids = members.map(m => m.id);
    const balances = {};
    ids.forEach(id => { balances[id] = 0; });
    for (const exp of expenses) {
      const shares = computeShares(exp, ids);
      balances[exp.payerId] += exp.amountMinor;
      for (const id in shares) balances[id] -= shares[id];
    }
    return balances;
  }

  /* ---------- Settle up: the FEWEST payments to clear every balance ----------
     Idea: if a smaller group of people already cancels out to zero, they can settle
     among themselves. The more such groups we find, the fewer payments we need.
     Minimum payments = (people with a balance) - (number of zero-sum groups).
     We find the best grouping exactly for up to 14 people, then fall back to a
     simple greedy method for bigger groups. */
  function greedyTransfers(people) {
    const cred = people.filter(p => p.v > 0).map(p => ({ id: p.id, v: p.v }));
    const debt = people.filter(p => p.v < 0).map(p => ({ id: p.id, v: -p.v }));
    const out = [];
    while (cred.length && debt.length) {
      cred.sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1));
      debt.sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1));
      const pay = Math.min(cred[0].v, debt[0].v);
      out.push({ from: debt[0].id, to: cred[0].id, amountMinor: pay });
      cred[0].v -= pay;
      debt[0].v -= pay;
      if (cred[0].v === 0) cred.shift();
      if (debt[0].v === 0) debt.shift();
    }
    return out;
  }

  function settleUp(balances) {
    const people = Object.keys(balances)
      .filter(id => balances[id] !== 0)
      .sort()
      .map(id => ({ id, v: balances[id] }));
    if (people.reduce((a, p) => a + p.v, 0) !== 0) {
      throw new Error("Balances do not add up to zero. Something is wrong with the data.");
    }
    if (people.length === 0) return [];
    if (people.length > 14) return greedyTransfers(people);

    const n = people.length, N = 1 << n;
    const sum = new Array(N).fill(0);
    for (let mask = 1; mask < N; mask++) {
      const low = 31 - Math.clz32(mask & -mask);
      sum[mask] = sum[mask & (mask - 1)] + people[low].v;
    }
    // dp[mask] = most zero-sum groups we can form from the people in mask
    const dp = new Int16Array(N);
    const removed = new Int8Array(N);
    for (let mask = 1; mask < N; mask++) {
      let best = -1, who = 0;
      for (let i = 0; i < n; i++) {
        if (mask & (1 << i)) {
          const val = dp[mask ^ (1 << i)];
          if (val > best) { best = val; who = i; }
        }
      }
      dp[mask] = best + (sum[mask] === 0 ? 1 : 0);
      removed[mask] = who;
    }
    // walk back to get an ordering, then cut it wherever the running total is zero
    const order = [];
    for (let mask = N - 1; mask > 0; mask ^= (1 << removed[mask])) order.push(removed[mask]);
    order.reverse();
    const transfers = [];
    let group = [], running = 0;
    for (const idx of order) {
      group.push(people[idx]);
      running += people[idx].v;
      if (running === 0) {
        transfers.push(...greedyTransfers(group));
        group = [];
      }
    }
    return transfers;
  }

  /* ---------- Can we remove this member? Only if they are in no expenses. ---------- */
  function canRemoveMember(memberId, expenses) {
    return !expenses.some(e =>
      e.payerId === memberId || e.participants.some(p => p.memberId === memberId));
  }

  return { toMinor, formatMinor, allocate, computeShares, computeBalances, settleUp, canRemoveMember };
})();

if (typeof module !== "undefined") module.exports = Engine;
