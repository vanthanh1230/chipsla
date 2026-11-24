import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { createInterface } from "node:readline/promises";
import { compile } from "../web/compiler.mjs";

const rpc = "https://rpc.xlayer.tech";
const baselineFee = 1300000000000000n;
const address = /^0x[0-9a-f]{40}$/i;

function integer(value, min, max) {
  if (!/^\d+$/.test(String(value)) || typeof value === "number" && !Number.isSafeInteger(value)) {
    throw Error("Use decimal integer strings for deployment values");
  }
  const number = BigInt(value);
  if (number < min || number > max) throw Error("Deployment value out of range");
  return number;
}

export function makePlan(config, action) {
  if (!["tapeout", "bond"].includes(action)) throw Error("Choose tapeout or bond");
  const { processor, provider } = config;
  if (![processor, provider].every(value => address.test(value) && !/^0x0{40}$/i.test(value))) {
    throw Error("Set processor and provider addresses");
  }
  if (typeof config.sequential !== "boolean") throw Error("Set sequential to true or false");
  const circuit = compile(config.rules, config.sequential);
  const gasPrice = integer(config.gasPriceWei ?? "20000001", 1n, 10n ** 15n);
  const gasBudget = integer(config.gasBudget, 21000n, 100000000n);
  const deposit = action === "bond" ? integer(config.depositWei, 1n, 10n ** 30n) : 0n;
  const feeBudget = action === "tapeout" ?
    integer(config.maxTapeoutFeeWei ?? baselineFee, 0n, 10n ** 21n) : 0n;
  const netlist = "0x" + Buffer.from(circuit.netlist).toString("hex");
  const wallet = ["--rpc-url", rpc, "--ledger", "--from", provider];
  const tapeout = [processor, "tapeout(bytes,uint32,uint32)", netlist, String(circuit.nIn), String(circuit.nOut)];
  let bondArgs = [];
  if (action === "bond") {
    const { customer, probes } = config;
    if (!Array.isArray(probes) || probes.length !== 3 ||
        ![customer, ...probes].every(value => address.test(value) && !/^0x0{40}$/i.test(value)) ||
        new Set(probes.map(probe => probe.toLowerCase())).size !== 3) {
      throw Error("Set a customer and three distinct probe addresses");
    }
    const id = integer(config.circuitId, 0n, 2n ** 256n - 1n);
    const cap = integer(config.periodCapWei, 1n, 10n ** 30n);
    const timing = [config.periodSeconds, config.periodCount, config.graceSeconds].map(
      value => String(integer(value, 1n, 4294967295n))
    );
    bondArgs = ["contracts/SLABond.sol:SLABond", ...wallet, "--value", String(deposit),
      "--gas-limit", String(gasBudget), "--gas-price", String(gasPrice), "--broadcast", "--constructor-args",
      customer, "[" + probes.join(",") + "]", processor, String(id), String(config.sequential),
      String(cap), ...timing];
  }
  return { circuit, gasPrice, gasBudget, feeBudget, deposit, tapeout, bondArgs, wallet,
    total: gasPrice * gasBudget + feeBudget + deposit };
}

function run(program, args, capture = false) {
  const result = spawnSync(program, args, { encoding: "utf8", stdio: capture ? "pipe" : "inherit" });
  if (result.error || result.status !== 0) throw Error(program + " failed", { cause: result.error });
  return result.stdout?.trim();
}

function okb(wei) {
  const digits = String(wei).padStart(19, "0");
  return digits.slice(0, -18) + "." + digits.slice(-18).replace(/0+$/, "").padEnd(1, "0");
}

async function main() {
  const [filename, action, mode = "--dry-run"] = process.argv.slice(2);
  if (!filename || !["--dry-run", "--execute"].includes(mode)) {
    throw Error("Usage: node scripts/deploy.mjs config.json tapeout|bond --dry-run|--execute");
  }
  const config = JSON.parse(readFileSync(filename, "utf8"));
  const plan = makePlan(config, action);
  console.log("X Layer 196 · " + action + " · " + config.processor);
  console.log(plan.circuit.gateCount + " gates, including " + plan.circuit.nState + " LATCH");
  console.log("Configured upper budget: " + okb(plan.total) + " OKB including fee limit and bond principal");
  console.log("Transistor acquisition and optional DeWEB container have separate costs.");
  if (mode === "--dry-run") return;
  const participants = [config.processor, config.provider, config.customer, ...(config.probes ?? [])];
  if (participants.some(value => /^0x0{38}1[1-6]$/i.test(value))) {
    throw Error("Replace all example addresses before live deployment");
  }

  if (run("cast", ["chain-id", "--rpc-url", rpc], true) !== "196") throw Error("Wrong chain");
  const gas = ["--gas-limit", String(plan.gasBudget), "--gas-price", String(plan.gasPrice)];
  let args;
  if (action === "tapeout") {
    const value = run("cast", ["call", config.processor, "TAPEOUT_FEE()(uint256)", "--rpc-url", rpc], true);
    const fee = BigInt(value.split(/\s+/)[0]);
    if (fee > plan.feeBudget) throw Error("Live tape-out fee exceeds the configured budget");
    const estimate = BigInt(run("cast", ["estimate", ...plan.tapeout,
      "--rpc-url", rpc, "--from", config.provider, "--value", String(fee)], true));
    if (estimate > plan.gasBudget) throw Error("Estimated gas exceeds the configured budget");
    console.log("Live tape-out fee: " + okb(fee) + " OKB; estimated gas: " + estimate);
    args = ["send", ...plan.tapeout, ...plan.wallet, ...gas, "--value", String(fee), "--json"];
  } else {
    console.log("Verify the circuit ID and netlist from your tape-out receipt before funding the bond.");
  }
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  try {
    if (await prompt.question("Type " + action + " on X Layer 196 to open Ledger confirmation: ") !==
        action + " on X Layer 196") throw Error("Confirmation text did not match");
  } finally {
    prompt.close();
  }
  if (action === "tapeout") run("cast", args);
  else run("forge", ["create", ...plan.bondArgs]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

