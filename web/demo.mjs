import { compile, evaluate, defaults } from "./compiler.mjs";

export function settlePreview(circuit, uptime, previousBreach, balance, cap) {
  const outcome = evaluate(circuit, uptime, previousBreach);
  const proposed = cap * BigInt(outcome.credit) / 10000n;
  const payout = proposed < balance ? proposed : balance;
  return { ...outcome, payout, balance: balance - payout };
}

if (typeof document !== "undefined") {
  const element = id => document.getElementById(id);
  const rules = element("rules");
  const percent = bps => (bps / 100).toFixed(2) + "%";
  rules.value = JSON.stringify(defaults, null, 2);
  let breached = false;
  let balance = 10000n;
  let period = 0;
  function render(action) {
    try {
      const circuit = compile(JSON.parse(rules.value), element("latch").checked);
      const uptime = Number(element("uptime").value);
      if (!element("uptime").value) throw Error("Enter uptime in basis points");
      const result = settlePreview(circuit, uptime, breached, balance, 10000n);
      const hex = Array.from(circuit.netlist, byte => byte.toString(16).padStart(2, "0")).join("");
      element("circuit").textContent = circuit.gateCount + " gates · " + circuit.nState + " LATCH · " +
        circuit.nIn + " inputs · " + circuit.nOut + " outputs";
      element("hex").textContent = "0x" + hex;
      element("rate").textContent = percent(result.credit);
      if (action === "settle") {
        breached = result.breached;
        balance = result.balance;
        period++;
        element("events").textContent += "Period " + period + " · " + percent(uptime) +
          " uptime · " + result.payout + " demo units credited\n";
      }
      element("balance").textContent = balance + " units";
      element("state").textContent = breached ? "Previous period breached" : "No previous breach";
      element("error").textContent = "";
    } catch (error) {
      element("error").textContent = error.message;
    }
  }
  function reset() {
    breached = false;
    balance = 10000n;
    period = 0;
    element("events").textContent = "";
    render();
  }
  element("simulate").onclick = () => {
    element("uptime").value = 9800;
    render("settle");
  };
  element("settle").onclick = () => render("settle");
  element("reset").onclick = reset;
  rules.oninput = reset;
  element("latch").onchange = reset;
  element("uptime").oninput = () => render();
  reset();
}
