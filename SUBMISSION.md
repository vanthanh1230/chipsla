# ChipSLA submission draft

| Field | Draft |
| --- | --- |
| Project name | ChipSLA |
| Elevator pitch | Turn an uptime promise into a public TapeOut circuit and a funded service credit. When two authorized probes agree on a measurement, the bond applies the circuit and reserves the credit for the customer. |
| Target users | RPC endpoints, indexers, AI APIs and customers buying availability guarantees. Start with infrastructure providers offering enterprise plans and developer teams that need a verifiable service-credit policy. |
| Proposed business model | $29–$199 per month for multi-region probes and a ChipSLA Verified badge, plus 1% of settled credits. |
| Team background | TODO(user) |
| Name | TODO(user) |
| Nationality | TODO(user) |
| Telegram | TODO(user) |
| X account | TODO(user) |
| Public repository | TODO(user) |
| Website | TODO(user) |
| Demo video | TODO(user) |
| Chain and contracts | X Layer 196. Processor, circuit ID, SLA bond and deployment transaction links TODO(user). |

The prototype compiles uptime rules to TAP-02 NAND gates and a LATCH. The LATCH remembers whether the preceding period breached, so the next consecutive breach can double the credit rate. SLABond accepts matching EIP-712 attestations from two configured probes and calls the selected TapeOut evaluator. A self-contained static page previews the same circuit and is prepared for optional TapeKit/DeWEB publication. The browser demo, deployment dry-runs and local Foundry settlement tests pass. The compiled netlist matches the upstream TAP-02 reference evaluator. A read-only fork verified the expected TapeOut ABI on existing X Layer circuits; ChipSLA itself has not been deployed.

## Three-minute demo

| Time | Screen and narration |
| --- | --- |
| 0:00–0:25 | Introduce the problem. “An RPC provider promised 99.5% uptime. When it misses the mark, someone still has to interpret the SLA and process the credit.” |
| 0:25–0:55 | Show the rule table and expand the netlist. “The threshold and the credit become NAND gates. A LATCH records whether the last period breached.” |
| 0:55–1:30 | Click **Simulate 98% uptime** twice. Show the 2,500 and 5,000 demo-unit credits and the bond dropping from 10,000 to 2,500. |
| 1:30–2:05 | Run `forge test --offline --match-test testSettlementAndReentry -vvvv`. Point to two probe signatures, the circuit result and the customer claim. Identify whether the run uses the local fixture or an X Layer deployment. |
| 2:05–2:35 | Explain the target users and proposed subscription and settlement fees. Explain that the signer quorum is the trust boundary for measurements. |
| 2:35–3:00 | Show the processor and circuit ID if deployed, along with the static website link. End by showing how a customer can inspect the credit rule before relying on the bond. |

Fill in the final links and confirm the actual field labels before submitting.
