import { performance } from "node:perf_hooks";
import { setTimeout as wait } from "node:timers/promises";

export async function measure({ endpoint, samples, intervalMs, timeoutMs }, fetchSample = fetch) {
  const url = new URL(endpoint);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
      !Number.isSafeInteger(samples) || samples < 1 || samples > 10000 ||
      !Number.isSafeInteger(intervalMs) || !Number.isSafeInteger(timeoutMs) ||
      intervalMs < 1 || timeoutMs < 1 || timeoutMs > intervalMs) throw Error("Invalid probe settings");

  let up = 0;
  let latency = 0;
  const start = performance.now();
  for (let i = 0; i < samples; i++) {
    const delay = start + i * intervalMs - performance.now();
    if (delay > 0) await wait(delay);
    const began = performance.now();
    try {
      const response = await fetchSample(url, { signal: AbortSignal.timeout(timeoutMs), redirect: "error" });
      if (response.ok) {
        up++;
        latency += performance.now() - began;
      }
      await response.body?.cancel();
    } catch {
      // An HTTP failure or timeout counts as a missed sample.
    }
  }
  return { uptimeBps: Math.floor(up * 10000 / samples), latencyMs: up ? Math.round(latency / up) : 0 };
}

export function typedMeasurement(chainId, verifyingContract, period, metrics) {
  if (!Number.isSafeInteger(chainId) || chainId < 1 || !/^0x[\da-f]{40}$/i.test(verifyingContract) ||
      !Number.isSafeInteger(period) || period < 0 ||
      !Number.isInteger(metrics.uptimeBps) || metrics.uptimeBps < 0 || metrics.uptimeBps > 10000 ||
      !Number.isInteger(metrics.latencyMs) || metrics.latencyMs < 0 || metrics.latencyMs > 0xffffffff) {
    throw Error("Invalid measurement");
  }
  return {
    types: {
      EIP712Domain: [
        { name: "name", type: "string" }, { name: "version", type: "string" },
        { name: "chainId", type: "uint256" }, { name: "verifyingContract", type: "address" }
      ],
      Measurement: [
        { name: "period", type: "uint256" }, { name: "uptimeBps", type: "uint16" },
        { name: "latencyMs", type: "uint32" }
      ]
    },
    primaryType: "Measurement",
    domain: { name: "ChipSLA", version: "1", chainId, verifyingContract },
    message: { period, uptimeBps: metrics.uptimeBps, latencyMs: metrics.latencyMs }
  };
}

export async function attest(data, sign) {
  const signature = (await sign(data)).trim();
  if (!/^0x[\da-f]{128}(1b|1c)$/i.test(signature)) throw Error("Invalid signer response");
  return { ...data, signature };
}
