/* app.js  (OWNER: Person 2)
   Connects the screens (index.html) to the engine (engine.js).
   Person 2 never changes the math. Call the Engine functions instead:
     Engine.toMinor("12.50")                      -> 1250
     Engine.formatMinor(1250)                     -> "AED 12.50"
     Engine.computeBalances(members, expenses)    -> { memberId: netMinor }
     Engine.settleUp(balances)                    -> [ { from, to, amountMinor } ]
   If Engine throws an Error, show error.message to the user in plain words. */

// ---- the app's data lives here (see data shapes at the top of engine.js) ----
const state = {
  members: [],
  expenses: []
};

// ---- starter demo: proves engine.js is connected. Delete when real screens exist. ----
(function demo() {
  const status = document.getElementById("engineStatus");
  try {
    const members = [{ id: "a", name: "Aisha" }, { id: "b", name: "Bilal" }, { id: "c", name: "Chen" }];
    const expenses = [{
      id: "e1", description: "Groceries", amountMinor: Engine.toMinor("100"),
      payerId: "a", splitType: "equal",
      participants: [{ memberId: "a", value: 0 }, { memberId: "b", value: 0 }, { memberId: "c", value: 0 }]
    }];
    const balances = Engine.computeBalances(members, expenses);
    const payments = Engine.settleUp(balances);
    const name = id => members.find(m => m.id === id).name;
    status.textContent = "Engine connected.";
    document.getElementById("demo").textContent = payments
      .map(p => name(p.from) + " pays " + name(p.to) + " " + Engine.formatMinor(p.amountMinor)).join("\n");
  } catch (e) {
    status.textContent = "Engine problem: " + e.message;
  }
})();
