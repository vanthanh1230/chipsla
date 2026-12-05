# ChipSLA

ChipSLA turns service-level agreements for RPC, indexer and AI API providers into a TapeOut circuit and a funded service credit. A customer can inspect the same rules the bond uses to settle an attested outage.

Two authorized probes must sign the same period, uptime and latency tuple. The bond evaluates uptime through the configured circuit, reserves the resulting credit, and makes it available for the customer to claim. A one-bit LATCH doubles the rate if the preceding period also breached. Credits are calculated against a fixed per-period base amount and limited by the remaining bond.

```mermaid
flowchart TD
  SLA["SLA tiers"] --> TAP["TAP-02 circuit"]
  Probe["Two probe signatures"] --> Bond["SLA bond"]
  TAP --> Bond
  Bond --> Claim["Customer claim"]
  SLA --> Page["Static preview"]
```

## Local run

Use Node.js 24, Foundry and Solidity 0.8.30. The verification run used Node.js 24.22.3 and Forge 1.7.1. There are no npm packages or Solidity imports outside the repository. Node builds the netlist, probe and web demo. Foundry compiles the bond, runs local EVM tests and supplies Cast for optional wallet signing and reads. Solidity is pinned in `foundry.toml`.

```powershell
node --test compiler/compiler.test.mjs probe/probe.test.mjs web/web.test.mjs scripts/deploy.test.mjs
node compiler/compile.mjs
node web/build.mjs
forge test --offline --no-match-test testForkReadOnly
forge test --offline --match-test testSettlementAndReentry -vvvv
```

Open `web/index.html` directly or serve it with any static host. The browser preview runs without network calls. The local EVM settlement test deploys a Solidity interpreter for the compiled NAND/LATCH fixture and checks bond credits and claims. The compiler uses 14 input bits and 14 output bits in basis points, packed least-significant bit first. A sequential build uses one bit of state. The default tiers compile to 312 gates with the LATCH or 199 gates without it.

The eight Node tests and both local Foundry tests passed, including 256 fuzz cases. If Forge cannot resolve or install its compiler, download the official Solidity 0.8.30 binary for your OS and append `--use "<path-to-solc>"` to the Forge command. See NOTES.md for the TAP-02 reference check and the pinned-block X Layer smoke test. The smoke test reads existing circuits, not a live ChipSLA deployment.

```powershell
$env:CHIPSLA_FORK_TEST = 'true'
forge test --match-test testForkReadOnly -vv
Remove-Item Env:CHIPSLA_FORK_TEST
```

## Probe measurements

Use a local JSON config with `endpoint`, `samples`, `intervalMs`, `timeoutMs`, `chainId`, `bond`, and zero-based `period`. Run `node probe/worker.mjs probe.local.json` during that period. An HTTP 2xx response counts as up. Latency is the mean time to response headers for successful samples. A JSON-RPC endpoint may require a dedicated HTTP health route to give status codes meaningful to this probe.

The operator coordinates the exact tuple across the authorized probes. Each signer reviews the tuple, sets it as `agreedMeasurement` with `uptimeBps` and `latencyMs`, and can sign using `node probe/worker.mjs probe.local.json --ledger`. Cast delegates approval to the hardware wallet. Anyone can relay a matching signature pair with the tuple to `settle`. The customer can call `claim` and specify a recipient.

## Deployment

| Item | Value |
| --- | --- |
| X Layer chain ID | 196 |
| TapeOut processor proxy | TODO(user) |
| SLA circuit ID | TODO(user) |
| SLABond address | TODO(user) |
| DeWEB container and site URL | TODO(user) |

The Step 0 baseline is 0.0013 OKB for tape-out plus gas. Confirm transistor mint price and availability with your chosen processor. Create a local copy of `scripts/deploy.example.json`, fill in your addresses and parameters, and dry-run each action. The output includes the configured fee ceiling, gas budget and any bond principal. Confirm the user-supplied deployment budget separately from the bond principal.

```powershell
Copy-Item scripts/deploy.example.json deploy.local.json
node scripts/deploy.mjs deploy.local.json tapeout --dry-run
node scripts/deploy.mjs deploy.local.json bond --dry-run
```

After local acceptance tests pass, a wallet operator can run the tape-out action with `--execute`, verify the minted circuit ID and bytes from the receipt, add the ID to their config, then run the bond action with `--execute`. Each action prompts and opens Ledger confirmation. The execution paths still need operator validation. The website's self-contained HTML is intended for TapeKit/DeWEB publishing. Set up and verify the optional Container separately.

## Limits and business model

Two probes can attest misleading data. The contract checks membership and matching signatures, while the probe operator coordinates measurements. Latency is signed for auditability. The demo circuit uses uptime to determine credits. Periods settle in order, so missing quorum can block later periods until the provider can refund unused principal after expiry. Accrued customer credits remain claimable. The provider chooses the processor and circuit ID, and customers should verify the circuit bytes, the processor and its upgrade assumptions before relying on a bond. The prototype has no independent security audit.

Proposed pricing is $29–$199 per month for multi-region probes and a ChipSLA Verified badge, plus 1% of settled credits. The prototype does not charge either fee.


## Read-only X Layer demo

Open `web/index.html` in Chrome, click **Simulate 98% uptime** twice, then click
**Verify latest debit (read-only)**. The local SLA preview calculates the debit.
An existing TapeOut circuit (processor `0xF9bBdc7f678eb3A49D338ffAcDaaD9339de50a0F`,
circuit **2**) independently reconciles the arithmetic: remaining bond + credit
should equal the previous balance. The result displays the actual X Layer block,
input bytes and output bytes. For period 2, `0xc4098813` returns `0x4c1d`
(little-endian 7500). The browser calls `eth_call` against a pinned block after
checking chain ID 196. No wallet or transaction is needed. This does not verify
uptime, execute a settlement or imply that ChipSLA's own SLA circuit or bond is deployed.

The demo works locally without network access; only this optional check requires
`https://rpc.xlayer.tech`. Run the offline checks with `node --test web/tapeout.test.mjs`.
Set `CHIPSLA_LIVE_RPC=true` to additionally exercise both debits against the
public RPC (in PowerShell: `$env:CHIPSLA_LIVE_RPC='true'` before running the tests).
