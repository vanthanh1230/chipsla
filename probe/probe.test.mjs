import { test } from "node:test";
import assert from "node:assert/strict";
import { attest, measure, typedMeasurement } from "./measurement.mjs";

test("HTTP status and fetch failures reduce uptime", async () => {
  let calls = 0;
  const result = await measure({ endpoint: "http://localhost", samples: 3, intervalMs: 2, timeoutMs: 2 },
    async () => {
      calls++;
      if (calls === 3) throw Error("offline");
      return { ok: calls === 1 };
    });
  assert.equal(result.uptimeBps, 3333);
  assert.ok(result.latencyMs >= 0);
});

test("signer receives the bond domain and exact measurement", async () => {
  const data = typedMeasurement(196, "0x" + "12".repeat(20), 1, { uptimeBps: 9800, latencyMs: 42 });
  const signature = "0x" + "12".repeat(64) + "1b";
  assert.equal((await attest(data, value => {
    assert.deepEqual(value.message, { period: 1, uptimeBps: 9800, latencyMs: 42 });
    assert.equal(value.domain.chainId, 196);
    return signature;
  })).signature, signature);
  await assert.rejects(attest(data, () => "bad"));
});
