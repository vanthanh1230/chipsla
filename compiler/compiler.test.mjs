import assert from "node:assert/strict";
import { test } from "node:test";
import { compile, defaults, evaluate } from "../web/compiler.mjs";

test("every supported input and state matches the SLA table", () => {
  for (const rules of [defaults, [{ below: 1, credit: 5000 }, { below: 10000, credit: 37 }]]) {
    for (const sequential of [false, true]) {
      const circuit = compile(rules, sequential);
      for (const previous of [false, true]) {
        for (let uptime = 0; uptime <= 10000; uptime++) {
          const tier = rules.find(rule => uptime < rule.below);
          assert.deepEqual(evaluate(circuit, uptime, previous), {
            credit: (tier?.credit ?? 0) * (sequential && previous ? 2 : 1),
            breached: sequential && !!tier
          });
        }
      }
    }
  }
});

test("byte encoding, gate references and feedback satisfy TAP-02", () => {
  const { netlist, nIn, nOut, gateCount } = compile(defaults);
  const data = Buffer.from(netlist);
  let signal = nIn + 2;
  let latches = 0;
  for (let i = 0; i < data.length;) {
    const opcode = data[i++];
    if (opcode === 1) {
      latches++;
      assert.ok(data.readUIntBE(i, 3) < nIn + 2 + gateCount);
      i += 3;
    } else {
      assert.equal(opcode, 0);
      assert.ok(data.readUIntBE(i, 3) < signal);
      assert.ok(data.readUIntBE(i + 3, 3) < signal);
      i += 6;
    }
    signal++;
  }
  assert.equal(latches, 1);
  assert.equal(signal, nIn + 2 + gateCount);
  assert.equal(nOut, 14);
  assert.throws(() => compile([{ below: 1, credit: 5001 }]));
});
