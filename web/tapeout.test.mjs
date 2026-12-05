import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import { reconcileTapeOut, tapeoutProcessor, tapeoutRpc } from "./tapeout.mjs";

const word = n => n.toString(16).padStart(64, "0");
const abi = data => "0x" + word(32) + word(2) + data.padEnd(64, "0");
const debit = { before: 7500n, credit: 5000n, after: 2500n };

function mockRpc({ output = abi("4c1d"), chain = "0xc4", pause, observe = () => {} } = {}) {
  return async (url, init) => {
    assert.equal(url, tapeoutRpc);
    assert.equal(init.credentials, "omit");
    assert.equal(init.method, "POST");
    const payload = JSON.parse(init.body);
    observe(payload);
    const results = { eth_chainId: chain, eth_blockNumber: "0x4a199c2", eth_call: output };
    assert.ok(Object.hasOwn(results, payload.method));
    if (payload.method === "eth_call" && pause) await pause;
    return { ok: true, json: async () => ({ jsonrpc: "2.0", id: payload.id, result: results[payload.method] }) };
  };
}

test("read-only evaluation pins X Layer block, encodes inputs and decodes the result", async () => {
  const calls = [];
  const result = await reconcileTapeOut(debit, mockRpc({ observe: p => calls.push(p) }));
  assert.deepEqual(calls.map(p => p.method), ["eth_chainId", "eth_blockNumber", "eth_call"]);
  assert.deepEqual(calls[2].params, [{ to: tapeoutProcessor,
    data: "0x934d06ea" + word(2) + word(64) + word(4) + "c4098813".padEnd(64, "0") }, "0x4a199c2"]);
  assert.deepEqual(result, { block: BigInt("0x4a199c2"), input: "0xc4098813",
    output: "0x4c1d", total: 7500n, matches: true });
});

test("mismatch is not verified; malformed responses and wrong networks fail closed", async () => {
  assert.equal((await reconcileTapeOut(debit, mockRpc({ output: abi("0100") }))).matches, false);
  await assert.rejects(reconcileTapeOut(debit, mockRpc({ output: "0x" })), /Invalid TapeOut output/);
  const calls = [];
  await assert.rejects(reconcileTapeOut(debit, mockRpc({ chain: "0x1", observe: p => calls.push(p.method) })), /not X Layer/);
  assert.deepEqual(calls, ["eth_chainId"]);
  await assert.rejects(reconcileTapeOut({ ...debit, after: 65536n }, () => assert.fail("unexpected network call")), /Invalid demo debit/);
});

function demo(fetch) {
  const html = readFileSync(new URL("index.html", import.meta.url), "utf8");
  const nodes = Object.fromEntries(Array.from(html.matchAll(/id="([^"]+)"/g),
    ([, id]) => [id, { value: id === "uptime" ? "10000" : "", checked: id === "latch" }]));
  const script = html.match(/<script type="module">([\s\S]+)<\/script>/)[1];
  new Script(script.replace(/^export /gm, "")).runInNewContext({ document: { getElementById: id => nodes[id] }, fetch, AbortSignal });
  return nodes;
}

test("standalone demo checks the latest debit without altering the balance", async () => {
  const ui = demo(mockRpc());
  assert.equal(ui["verify-live"].disabled, true);
  ui.simulate.onclick();
  ui.simulate.onclick();
  await ui["verify-live"].onclick();
  assert.match(ui["live-status"].textContent, /Verified on X Layer at block \d+ \(period 2\)/);
  assert.match(ui["live-evidence"].textContent, /2500 remaining \+ 5000 credited = 7500/);
  assert.equal(ui.balance.textContent, "2500 units");
});

test("old results are discarded after reset; network errors leave settlement intact", async () => {
  let release;
  const pause = new Promise(resolve => { release = resolve; });
  const ui = demo(mockRpc({ pause }));
  ui.simulate.onclick();
  const pending = ui["verify-live"].onclick();
  ui.reset.onclick();
  release();
  await pending;
  assert.equal(ui["live-evidence"].textContent, "");
  assert.equal(ui["verify-live"].disabled, true);
  const failed = demo(async () => { throw Error("offline"); });
  failed.simulate.onclick();
  await failed["verify-live"].onclick();
  assert.match(failed["live-status"].textContent, /unavailable: offline/);
  assert.equal(failed.balance.textContent, "7500 units");
  assert.equal(failed["verify-live"].disabled, false);
});

test("standalone demo evaluates both debit examples against the public X Layer RPC", {
  skip: process.env.CHIPSLA_LIVE_RPC !== "true"
}, async t => {
  const ui = demo(globalThis.fetch);
  for (const [period, total] of [10000, 7500].entries()) {
    ui.simulate.onclick();
    await ui["verify-live"].onclick();
    assert.match(ui["live-status"].textContent, new RegExp("Verified on X Layer at block [0-9]+ \\(period " + (period + 1) + "\\)"));
    assert.match(ui["live-evidence"].textContent, new RegExp("credited = " + total));
    t.diagnostic(ui["live-status"].textContent + " " + ui["live-evidence"].textContent.replace("\n", " | "));
  }
});

