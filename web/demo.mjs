import { compile, evaluate, defaults } from "./compiler.mjs";

import { reconcileTapeOut, tapeoutProcessor, tapeoutCircuit } from "./tapeout.mjs";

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
  let lastDebit;
  const verify = element("verify-live");
  const status = element("live-status");
  const evidence = element("live-evidence");
  const processorLink = element("processor-link");
  processorLink.textContent = tapeoutProcessor;
  processorLink.href = "https://web3.okx.com/explorer/xlayer/address/" + tapeoutProcessor;
  element("live-id").textContent = tapeoutCircuit;

  function refreshLive(debit) {
    lastDebit = debit;
    verify.disabled = !debit;
    status.textContent = debit ? "Ready to check period " + debit.period + "." : "Settle a demo period to enable the live check.";
    evidence.textContent = "";
  }

  verify.onclick = async () => {
    const debit = lastDebit;
    if (!debit || verify.disabled) return;
    verify.disabled = true;
    status.textContent = "Reading the TapeOut circuit on X Layer...";
    evidence.textContent = "";
    try {
      const result = await reconcileTapeOut(debit);
      if (lastDebit !== debit) return;
      status.textContent = (result.matches ? "Verified" : "Mismatch") + " on X Layer at block " +
        result.block + " (period " + debit.period + ").";
      evidence.textContent = debit.after + " remaining + " + debit.credit + " credited = " +
        result.total + " (expected " + debit.before + ")\n" +
        "Input " + result.input + " | Output " + result.output;
    } catch (error) {
      if (lastDebit !== debit) return;
      status.textContent = "Live check unavailable: " + error.message + ". Try again; the simulation is unchanged.";
    } finally {
      if (lastDebit === debit) verify.disabled = false;
    }
  };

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
        refreshLive({ period: period + 1, before: balance, credit: result.payout, after: result.balance });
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
    refreshLive();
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
