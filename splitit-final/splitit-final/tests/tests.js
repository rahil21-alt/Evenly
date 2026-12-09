/* ====================================================================
   tests.js  (OWNER: Person 3)
   Each test is a name + a function. If it throws, the test FAILS.
   Add a new test every time you think of an edge case a judge might try.
==================================================================== */
function runTests(Engine) {
  const tests = [];
  const test = (name, fn) => tests.push({ name, fn });
  const eq = (a, b, msg) => {
    if (JSON.stringify(a) !== JSON.stringify(b))
      throw new Error((msg || "Expected") + ": " + JSON.stringify(b) + " but got " + JSON.stringify(a));
  };
  const throws = (fn, msg) => {
    let threw = false;
    try { fn(); } catch (e) { threw = true; }
    if (!threw) throw new Error(msg || "Expected an error but none was thrown");
  };
  const sum = arr => arr.reduce((a, b) => a + b, 0);
  const M = (...ids) => ids.map(id => ({ id, name: id }));
  const part = (...ids) => ids.map(id => ({ memberId: id, value: 0 }));
  const exp = (over) => Object.assign(
    { id: "e", description: "x", amountMinor: 9000, payerId: "A", splitType: "equal", participants: part("A", "B", "C") }, over);

  /* ----- Money parsing and formatting ----- */
  test("toMinor parses normal amounts", () => {
    eq(Engine.toMinor("12.5"), 1250);
    eq(Engine.toMinor("0.05"), 5);
    eq(Engine.toMinor("1,200"), 120000);
    eq(Engine.toMinor("7"), 700);
  });
  test("toMinor rejects bad input (negative, letters, empty, 3 decimals)", () => {
    ["-5", "abc", "", "1.234", "1.2.3"].forEach(s => throws(() => Engine.toMinor(s), "should reject '" + s + "'"));
  });
  test("formatMinor shows AED with two decimals", () => {
    eq(Engine.formatMinor(1250), "AED 12.50");
    eq(Engine.formatMinor(5), "AED 0.05");
    eq(Engine.formatMinor(-1000), "-AED 10.00");
  });

  /* ----- Splitting ----- */
  test("AED 100 split 3 ways adds up exactly (no lost fils)", () => {
    const s = Engine.computeShares(exp({ amountMinor: 10000 }), ["A", "B", "C"]);
    eq(sum(Object.values(s)), 10000);
    eq(Object.values(s).sort(), [3333, 3333, 3334]);
  });
  test("AED 0.01 split 3 ways still adds up", () => {
    const s = Engine.computeShares(exp({ amountMinor: 1 }), ["A", "B", "C"]);
    eq(sum(Object.values(s)), 1);
  });
  test("shares 2:1 of AED 90 -> 60 and 30", () => {
    const e = exp({ splitType: "shares", participants: [{ memberId: "A", value: 2 }, { memberId: "B", value: 1 }] });
    const s = Engine.computeShares(e, ["A", "B", "C"]);
    eq(s, { A: 6000, B: 3000 });
  });
  test("percent 50/30/20 works", () => {
    const e = exp({ splitType: "percent", participants: [{ memberId: "A", value: 50 }, { memberId: "B", value: 30 }, { memberId: "C", value: 20 }] });
    eq(Engine.computeShares(e, ["A", "B", "C"]), { A: 4500, B: 2700, C: 1800 });
  });
  test("percent that adds to 99 is rejected", () => {
    const e = exp({ splitType: "percent", participants: [{ memberId: "A", value: 50 }, { memberId: "B", value: 30 }, { memberId: "C", value: 19 }] });
    throws(() => Engine.computeShares(e, ["A", "B", "C"]));
  });
  test("exact amounts must add up to the total", () => {
    const bad = exp({ splitType: "exact", participants: [{ memberId: "A", value: 5000 }, { memberId: "B", value: 3000 }] });
    throws(() => Engine.computeShares(bad, ["A", "B", "C"]));
    const good = exp({ splitType: "exact", participants: [{ memberId: "A", value: 5000 }, { memberId: "B", value: 4000 }] });
    eq(Engine.computeShares(good, ["A", "B", "C"]), { A: 5000, B: 4000 });
  });

  /* ----- Bad input ----- */
  test("zero, negative and decimal amounts are rejected", () => {
    [0, -100, 10.5].forEach(a => throws(() => Engine.computeShares(exp({ amountMinor: a }), ["A", "B", "C"]), "amount " + a));
  });
  test("unknown payer, unknown participant, duplicate, empty list are rejected", () => {
    const ids = ["A", "B", "C"];
    throws(() => Engine.computeShares(exp({ payerId: "Z" }), ids));
    throws(() => Engine.computeShares(exp({ participants: part("A", "Z") }), ids));
    throws(() => Engine.computeShares(exp({ participants: part("A", "A") }), ids));
    throws(() => Engine.computeShares(exp({ participants: [] }), ids));
  });

  /* ----- Balances ----- */
  test("payer who is not in the split is owed the full amount", () => {
    const b = Engine.computeBalances(M("A", "B", "C"), [exp({ participants: part("B", "C") })]);
    eq(b, { A: 9000, B: -4500, C: -4500 });
  });
  test("balances always add up to zero", () => {
    const b = Engine.computeBalances(M("A", "B", "C"), [exp({ amountMinor: 10001 })]);
    eq(sum(Object.values(b)), 0);
  });

  /* ----- Settle up ----- */
  test("dinner for 3: A paid 90 -> B and C each pay A 30", () => {
    const b = Engine.computeBalances(M("A", "B", "C"), [exp()]);
    const t = Engine.settleUp(b);
    eq(t.length, 2);
    eq(t.map(x => x.amountMinor).sort(), [3000, 3000]);
  });
  test("single-member group has nothing to settle", () => {
    const b = Engine.computeBalances(M("A"), [exp({ participants: part("A") })]);
    eq(Engine.settleUp(b), []);
  });
  test("everyone already even -> no payments", () => {
    const e1 = exp({ id: "1", amountMinor: 5000, payerId: "A", participants: part("A", "B") });
    const e2 = exp({ id: "2", amountMinor: 5000, payerId: "B", participants: part("A", "B") });
    eq(Engine.settleUp(Engine.computeBalances(M("A", "B"), [e1, e2])), []);
  });
  test("two independent pairs settle with 2 payments, not 3", () => {
    // balances: A +10, B -10, C +7, D -7  -> best is A<-B and C<-D
    const t = Engine.settleUp({ A: 1000, B: -1000, C: 700, D: -700 });
    eq(t.length, 2);
  });
  test("optimal settle-up beats the simple method (4 payments, not 5)", () => {
    // P3 and P6 cancel out (+5, -5), and P0/P2/P4/P5 form a second group with P1.
    const t = Engine.settleUp({ P0: 400, P1: -800, P2: 400, P3: 500, P4: -200, P5: 200, P6: -500 });
    eq(t.length, 4);
  });
  test("settleUp throws if balances do not add to zero", () => {
    throws(() => Engine.settleUp({ A: 100, B: -50 }));
  });

  /* ----- Remove member ----- */
  test("cannot remove a member who is in an expense", () => {
    eq(Engine.canRemoveMember("A", [exp()]), false);
    eq(Engine.canRemoveMember("Z", [exp()]), true);
  });

  /* ----- Stress test: 300 random groups ----- */
  test("stress test: 300 random groups always settle to exactly zero", () => {
    let seed = 12345;
    const rnd = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
    for (let round = 0; round < 300; round++) {
      const n = ri(2, 9);
      const ids = Array.from({ length: n }, (_, i) => "P" + i);
      const expenses = [];
      for (let k = 0; k < ri(1, 12); k++) {
        const chosen = ids.filter(() => rnd() < 0.6);
        if (chosen.length === 0) chosen.push(ids[0]);
        const type = ["equal", "shares", "percent"][ri(0, 2)];
        let participants;
        if (type === "equal") participants = part(...chosen);
        else if (type === "shares") participants = chosen.map(id => ({ memberId: id, value: ri(1, 4) }));
        else {
          // random whole percentages that add up to exactly 100
          let left = 100;
          participants = chosen.map((id, i) => {
            const v = i === chosen.length - 1 ? left : ri(0, left);
            left -= v;
            return { memberId: id, value: v };
          });
        }
        expenses.push({ id: "e" + k, description: "r", amountMinor: ri(1, 500000), payerId: ids[ri(0, n - 1)], splitType: type, participants });
      }
      const balances = Engine.computeBalances(M(...ids), expenses);
      eq(sum(Object.values(balances)), 0, "balances sum");
      const transfers = Engine.settleUp(balances);
      const after = Object.assign({}, balances);
      transfers.forEach(t => {
        if (t.amountMinor <= 0 || t.from === t.to) throw new Error("bad transfer");
        after[t.from] += t.amountMinor; after[t.to] -= t.amountMinor;
      });
      Object.values(after).forEach(v => { if (v !== 0) throw new Error("not fully settled in round " + round); });
      const owing = Object.values(balances).filter(v => v !== 0).length;
      if (transfers.length > Math.max(0, owing - 1)) throw new Error("too many payments in round " + round);
    }
  });

  /* ----- run ----- */
  return tests.map(t => {
    try { t.fn(); return { name: t.name, pass: true }; }
    catch (e) { return { name: t.name, pass: false, error: e.message }; }
  });
}
if (typeof module !== "undefined") module.exports = { runTests };
