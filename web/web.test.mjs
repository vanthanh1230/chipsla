import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import { compile, defaults } from "./compiler.mjs";
import { settlePreview } from "./demo.mjs";

test("two outages debit the bond with doubled credit on the second", () => {
  const circuit = compile(defaults);
  const first = settlePreview(circuit, 9800, false, 10000n, 10000n);
  assert.equal(first.payout, 2500n);
  const second = settlePreview(circuit, 9800, first.breached, first.balance, 10000n);
  assert.equal(second.payout, 5000n);
  assert.equal(second.balance, 2500n);
  assert.equal(settlePreview(circuit, 9800, true, 2n, 10000n).payout, 2n);
});

test("standalone HTML wires the demo and changes the rendered balance", () => {
  const html = readFileSync(new URL("index.html", import.meta.url), "utf8");
  assert.doesNotMatch(html, /<(?:script|link)[^>]+(?:src|href)=/i);
  const script = html.match(/<script type="module">([\s\S]+)<\/script>/)[1];
  const nodes = Object.fromEntries(Array.from(html.matchAll(/id="([^"]+)"/g),
    ([, id]) => [id, { value: id === "uptime" ? "10000" : "", checked: id === "latch" }]));
  new Script(script.replace(/^export /gm, "")).runInNewContext({
    document: { getElementById: id => nodes[id] }
  });
  nodes.simulate.onclick();
  assert.equal(nodes.balance.textContent, "7500 units");
  nodes.simulate.onclick();
  assert.equal(nodes.balance.textContent, "2500 units");
});
