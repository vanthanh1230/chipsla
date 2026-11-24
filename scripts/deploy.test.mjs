import assert from "node:assert/strict";
import { test } from "node:test";
import { makePlan } from "./deploy.mjs";
import { defaults } from "../web/compiler.mjs";

const account = number => "0x" + String(number).padStart(40, "0");
const config = {
  processor: account(1), provider: account(2), customer: account(3),
  probes: [4, 5, 6].map(account), rules: defaults, sequential: true,
  circuitId: "1", periodCapWei: "10000", depositWei: "20000",
  gasBudget: "2000000", periodSeconds: "60", periodCount: "2", graceSeconds: "300"
};

test("tape-out budget and calldata use the compiler output", () => {
  const plan = makePlan(config, "tapeout");
  assert.equal(plan.total, 1340000002000000n);
  assert.equal(plan.tapeout[2].length, 2 + plan.circuit.netlist.length * 2);
  assert.deepEqual(plan.tapeout.slice(-2), ["14", "14"]);
});

test("bond budget includes principal and rejects ambiguous probe sets", () => {
  const plan = makePlan(config, "bond");
  assert.equal(plan.total, 40000002020000n);
  assert.ok(plan.bondArgs.includes("--ledger"));
  assert.throws(() => makePlan({ ...config, probes: [account(4), account(4), account(5)] }, "bond"));
});
