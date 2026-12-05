// Existing public TapeOut circuit used to reconcile a simulated debit.
// It does not implement ChipSLA's SLA policy or change any on-chain state.
export const tapeoutRpc = "https://rpc.xlayer.tech";
export const tapeoutProcessor = "0xF9bBdc7f678eb3A49D338ffAcDaaD9339de50a0F";
export const tapeoutCircuit = 2;

const abiWord = value => BigInt(value).toString(16).padStart(64, "0");
const little16 = value => (value & 255n).toString(16).padStart(2, "0") +
  (value >> 8n).toString(16).padStart(2, "0");

export async function reconcileTapeOut({ before, credit, after }, request = globalThis.fetch) {
  if (![before, credit, after].every(n => typeof n === "bigint" && n >= 0n && n <= 10000n) ||
      credit + after > 10000n) throw Error("Invalid demo debit");
  let id = 0;
  async function rpc(method, params = []) {
    const expectedId = ++id;
    const response = await request(tapeoutRpc, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: expectedId, method, params }),
      signal: AbortSignal.timeout(8000),
      credentials: "omit",
      redirect: "error"
    });
    if (!response.ok) throw Error("RPC returned HTTP " + response.status);
    const body = await response.json();
    if (body?.jsonrpc !== "2.0" || body.id !== expectedId ||
        body.error || typeof body.result !== "string") throw Error("Invalid response to " + method);
    return body.result;
  }
  if ((await rpc("eth_chainId")).toLowerCase() !== "0xc4") throw Error("RPC is not X Layer (196)");
  const block = await rpc("eth_blockNumber");
  if (!/^0x[1-9a-f][0-9a-f]{0,15}$/i.test(block)) throw Error("Invalid X Layer block number");

  // eval(uint256,bytes): a 32-bit input made of two little-endian uint16 values.
  const inputs = little16(after) + little16(credit);
  const data = "0x934d06ea" + abiWord(tapeoutCircuit) + abiWord(64) + abiWord(4) + inputs.padEnd(64, "0");
  const output = await rpc("eth_call", [{ to: tapeoutProcessor, data }, block]);
  const prefix = "0x" + abiWord(32) + abiWord(2);
  const bytes = output.slice(prefix.length, prefix.length + 4);
  if (!output.startsWith(prefix) || !/^[0-9a-f]{4}$/i.test(bytes) ||
      output.slice(prefix.length + 4) !== "0".repeat(60)) throw Error("Invalid TapeOut output");
  const total = BigInt("0x" + bytes.slice(2) + bytes.slice(0, 2));
  return { block: BigInt(block), input: "0x" + inputs, output: "0x" + bytes, total, matches: total === before };
}

