# ChipSLA — Step 0

**25/11/2026 (giờ Việt Nam) · Dừng trước Step 1.** Môi trường thực thi chặn kết nối TCP tới RPC công khai. Chưa có block X Layer làm mốc để xác minh phí, địa chỉ đang chạy hoặc gas. Kết quả dưới đây chưa đủ để quyết định ngân sách hay chọn processor.

## Kết quả

| Hạng mục | Kết quả | Bằng chứng |
| --- | --- | --- |
| Chain ID | Tài liệu OKX ghi X Layer mainnet là 196 | Cả ba lệnh RPC bên dưới lỗi trước khi nhận phản hồi |
| Circuit implementation | TapeKit và TAP-02 liệt kê `0x977f217887E085D298Cb3819cDAD5A0ee35F29B2`; beacon được liệt kê tại `0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C` | Chưa đọc được bytecode hoặc `implementation()` live. Circuit ID thuộc processor proxy cụ thể |
| `TAPEOUT_FEE` | Chưa xác minh được trên X Layer | TAP-02 ghi 0.0002 BNB cho BSC. Ngân sách OKB vẫn chưa xác minh |
| Gas `eval` ~500 cổng | Chưa đo được | Chưa chọn được processor/circuit ID và block để chạy benchmark |
| Processor Factory | Tài liệu liệt kê proxy `0x1f09DAeFA827f02CBb40967cc91b259763760761` | Chưa đọc được `cpuCount()`, `cpuAt(i)` hay giá mint. Chưa xác nhận được ứng viên giá 0 |
| Factory implementation | TapeKit X Layer ghi `0xb41c1e7602eb5734be2430b72178ccb814a5293d`. Research ghi FabX từng hiển thị `0x336e9F0F4c3fEe7C8c803377e4DEA00293f4ae2a`. TAP-02 còn liệt kê `0x74956236Ab64eD143933040B4137E8A352e4d17b` | FabX công khai địa chỉ proxy nhưng phần implementation tải động. Chưa đọc được slot ERC-1967 để chốt địa chỉ live |
| Reference TAP-02 | PASS trên Python 3.14.0, không cài dependency | 5 netlist encode lại đúng byte, 262 dòng truth table, 16 beat, 8 netlist lỗi bị từ chối đúng lý do, 5 ca đóng gói bit |

### ABI theo TAP-02 §6

Tài liệu đối chiếu ABI sau trên BSC. Trạng thái tương thích với bytecode X Layer còn chờ đọc RPC.

| Chữ ký | Selector | Kết quả / chế độ |
| --- | --- | --- |
| `tapeout(bytes,uint32,uint32)` | `0x7bd3ac1d` | payable, trả `uint256 id` |
| `eval(uint256,bytes)` | `0x934d06ea` | đọc, trả `bytes outputs` |
| `step(uint256,bytes,bytes)` | `0xe8281a1a` | đọc, nhận state trước inputs, trả `(bytes newState, bytes outputs)` |
| `beat(address,uint256,bytes)` | `0x1fc0021d` | thay đổi state on-chain |

Theo TAP-02, `eval` revert với mạch có LATCH. Để định giá ChipSLA, cần benchmark cả `eval` trên mạch tổ hợp ~500 cổng và `step` trên mạch NAND/LATCH tương đương.

### Lệnh đã chạy

```powershell
cast chain-id --rpc-url https://rpc.xlayer.tech
cast chain-id --rpc-url https://xlayerrpc.okx.com
cast chain-id --rpc-url https://xlayer.drpc.org
python --version
git rev-parse --show-toplevel
```

- Cả ba lệnh `cast` báo Windows socket error 10013. Một lần thử JSON-RPC `eth_chainId` qua curl tới endpoint chính cũng báo `Could not connect to server`.
- Kiểm tra Python chạy trực tiếp mã evaluator upstream lấy từ GitHub và đối chiếu từng output/state trong `vectors.json`, kiểm tra encode lại netlist và so lý do từ chối fixture lỗi. Git blob hash của nội dung tải được là `feaedc8b6be7baf7e5775177b2c9f239cdddd160` cho `reference.py` và `5a7cfb3a4fe1725b7ef1ff105f9651ce02a8e613` cho `vectors.json`. Hash reference từ danh sách API khác hash tải qua URL main, nên hash ở đây định danh chính xác nội dung đã chạy.
- Git trả `not a git repository`. Step 0 chỉ ghi báo cáo. Chưa có bước build hoặc commit.

## Điều kiện tiếp tục

1. Từ môi trường có HTTPS tới RPC công khai, xác nhận chain ID `196` và chốt block. Dùng `eth_getCode`, `cast call` cho beacon `implementation()(address)` và getter `TAPEOUT_FEE()(uint256)`. Đọc slot factory `0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc` tại cùng block; 20 byte cuối chỉ implementation.
2. Đọc `cpuCount()` và `cpuAt(i)`, lấy ABI transistor đang chạy rồi kiểm tra giá mint, phí protocol và nguồn cung còn lại. Chỉ liệt kê 2–3 ứng viên nếu dữ liệu đọc được xác nhận.
3. Trên processor proxy với circuit ID đã xác nhận bằng `circuitInfo`, chạy `eth_call` và `eth_estimateGas` cho mạch tổ hợp ~500 cổng. Lấy gas trong lời gọi nội bộ bằng trace trên fork cục bộ nếu cần tách intrinsic gas. Đo thêm `step` cho NAND/LATCH. Ghi input, số cổng, block, gas và giá gas để quy đổi sang OKB. Kiểm tra lại phép đo trên đường settlement của bond khi build được phép tiếp tục.
4. Nếu gas hoặc phí vượt ngân sách, phương án là giữ TAP-02 làm định dạng quy tắc công khai và chạy evaluator ngoài chain, còn settlement dùng hàm on-chain thực hiện bảng SLA tương đương. Cần chứng minh hai kết quả khớp cho toàn bộ miền input được hỗ trợ và xác nhận lại phần tích hợp hackathon trước khi đổi kiến trúc.

## Bổ sung: kết quả đọc RPC công khai (đọc-only, đo từ máy người dùng, 25/11/2026)

Đo bằng `cast` tới `https://rpc.xlayer.tech`, block 76,779,498.

| Hạng mục | Kết quả |
| --- | --- |
| Chain ID | 196 (xác nhận) |
| Gas price | 20,000,001 wei (0.02 gwei). Rất rẻ: một tx 2M gas khoảng 0.00004 OKB |
| Circuit implementation | `0x977f217887E085D298Cb3819cDAD5A0ee35F29B2` có bytecode (25,378 ký tự hex) |
| Circuit beacon `implementation()` | trả về đúng `0x977f2178...F29B2` (khớp) |
| Factory proxy `0x1f09...0761`, slot ERC-1967 | implementation live = `0x336e9F0F4c3fEe7C8c803377e4DEA00293f4ae2a` (khớp FabX; không phải `0xb41c...` trong config) |
| `TAPEOUT_FEE()` trên circuit impl | 1300000000000000 wei = **0.0013 OKB** |
| `cpuCount()` | 448 processors |

Còn lại cần đo (cần mạng, không đo được trong sandbox của Codex): chọn processor và circuit ID, `eval`/`step` gas cho mạch ~500 cổng, giá mint transistor. Ngân sách tạm tính: tape-out 0.0013 OKB + container 0.08 OKB (nếu dùng) + gas rất nhỏ. Tổng dự kiến dưới 0.15 OKB.

## Bổ sung 2: đo gas `eval`/`step` trên mạch thật (đọc-only, đo từ máy người dùng, X Layer 196)

Đo bằng `cast estimate` / `cast call` tới `https://rpc.xlayer.tech`, ngày 25/11/2026.

| Processor | Circuit ID | nIn | nOut | nState | Số cổng | Hàm | Gas ước lượng |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `0xF9bBdc7f678eb3A49D338ffAcDaaD9339de50a0F` | 1 | 36 | 14 | 0 | 1193 | `eval` | 2,795,739 |
| cùng | 2 | 32 | 16 | 0 | 205 | `eval` | 534,542 |
| cùng | 3 | 32 | 16 | 0 | 250 | `eval` | 635,727 |
| `0x839bdD6fa7A66416A609A735e11DE5411B98574e` | 4 | 0 | 1 | 2 | 10 | `step` | 113,272 |

Nhận xét:
- `eval` tốn khoảng 2.3k gas mỗi cổng (cộng chi phí cố định khoảng 60k). Mạch ~500 cổng khoảng 1.2M gas, tương đương 0.000024 OKB ở 0.02 gwei. Chi phí không đáng kể; mạch SLA 200-400 cổng là hợp lý.
- Hàm là `eval(uint256,bytes)` và `step(uint256,bytes,bytes)` gọi trên địa chỉ processor (proxy) và hoạt động đúng. `circuitInfo(uint256)` trả `(nIn, nOut, nState, gateCount)`.
- Ví dụ output: processor `0xF9bB...0F` id=2 với input `0x01234567` trả `0x468a`.
- Chưa đo: giá mint transistor và processor nào cho mint giá 0 để tape-out circuit của dự án. Việc tape-out do người dùng thực hiện.
- Kết luận Step 0: khả thi về phí và gas. Có thể build tiếp từ Step 1.

## Nguồn

- [OKX X Layer RPC endpoints](https://web3.okx.com/it/onchainos/dev-docs/xlayer/developer/rpc-endpoints/rpc-endpoints)
- [TAP-02 và bộ kiểm tra](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-02.md)
- [TapeKit X Layer config](https://github.com/TapeOutProtocol/TapeKit/blob/main/kernel/src/config.js)
- [FabX on-chain data](https://fabx.tech/en/stats)

## Step 0 — lần chạy lại ngày 25/11/2026 (giờ Việt Nam)

Kết quả do người dùng đo tại block 76,779,498 ở mục trên vẫn là dữ liệu RPC đã có: phí tape-out 0.0013 OKB, factory implementation `0x336e9F0F4c3fEe7C8c803377e4DEA00293f4ae2a`, 448 processor và gas price 20,000,001 wei.

Lần này, `cast rpc --rpc-url https://rpc.xlayer.tech eth_chainId` vẫn lỗi kết nối TCP (Windows 10013). Thử HTTP POST `eth_blockNumber` tới cùng endpoint bằng `curl.exe` cũng lỗi kết nối cổng 443 (curl code 7). Không nhận được phản hồi JSON-RPC.

| Mục còn lại | Trạng thái |
| --- | --- |
| Chọn processor và kiểm tra mint giá 0 | Chưa có dữ liệu RPC để xác nhận địa chỉ, giá và nguồn cung |
| `eval` cho mạch tổ hợp khoảng 500 cổng | Chưa đo |
| `step` cho mạch có LATCH | Chưa đo |

Tại giá gas tham chiếu, mỗi 1 triệu gas có chi phí thực thi L2 khoảng 0.00002 OKB. Đây là phép quy đổi từ giá gas trong NOTES, chưa phải phép đo và chưa tính các khoản phí giao dịch khác. Chưa có bằng chứng gas vượt ngân sách. Quyết định tiếp tục build vẫn chờ số đo thực tế.

Khi RPC khả dụng, dùng `cpuAt(i)` và ABI transistor để chọn processor. Trên từng processor được khảo sát, `nextId()` cho giới hạn trên của circuit ID và `circuitInfo(id)` trả nIn, nOut, nState, gateCount. Chọn mẫu gần 500 cổng có nState = 0 cho `eval` và xác nhận netlist có LATCH cho mẫu `step`. Hai mẫu có thể thuộc processor khác nhau nếu processor chọn để mint thiếu fixture phù hợp. Dùng `eth_call` và `eth_estimateGas` với cùng block và calldata, ghi rõ địa chỉ, ID, số cổng, input và state. Nếu cần tạo fixture, chỉ tạo trên fork cục bộ rồi đo tại đó.

Git repo hiện ở nhánh `main` và chưa có commit. Dừng trước Step 1. Chưa viết contract, tạo commit, push, dùng bí mật hay gửi giao dịch.

## Build verification

The Step 0 RPC measurements supplied above are the baseline for this build. Fresh reads of the X Layer RPC failed with Windows socket error 10013. The upstream TAP-02 fixture download also failed with curl error 7. Step 1 uses local exhaustive SLA-table and byte-structure tests. Running the new compiler output through the upstream reference and fixtures remains pending.

The workspace policy denied .git/index.lock, including for git add --dry-run. Build commits are made in separate Git metadata inside the project and exported as a bundle for import into main.

Step 2 adds SLABond and Foundry tests for the compiler netlist, quorum, settlement, claims, reentry, expiry and credit bounds. Foundry 1.9.0 panics in svm-rs while resolving the user home and no standalone solc is on PATH. Solidity compilation and the Foundry suite are pending. The opt-in fork smoke test is also pending because RPC access is blocked.

Step 3 tests measurement aggregation and EIP-712 payload construction with injected fetch and signing. The worker supports Cast hardware-wallet signing for an explicitly agreed tuple. Hardware signing was not run here. Independent probes can measure different tuples, so the demo requires each signer to review the same agreed values.

Step 4 builds a standalone HTML demo. The UI test executes the bundled script against a small DOM fixture and checks the two outage debits. The static page simulates accounting locally. The Foundry test is the separate settlement path and remains unexecuted.

Step 5 uses Ledger confirmation for signing. Dry-run plans are local and show the configured allowance for gas, fees and principal. The tape-out execution path checks the chain, live fee and gas estimate before prompting. Execution and optional container publishing were not verified in this environment. No mainnet operation was requested from Cast or Forge.

Step 6 documents dependencies, the wallet workflow, security assumptions and the split between verified browser behavior and pending EVM verification. The example config has synthetic addresses and is barred from live execution.

### Final verification and handoff

- The earlier failed Step 0 retries describe this sandbox. The successful Step 0 measurements supplied by the user are the build baseline.
- Node 24.15.0: run `node --test compiler/compiler.test.mjs probe/probe.test.mjs web/web.test.mjs scripts/deploy.test.mjs`. Eight tests passed. Both deploy dry-run commands in README succeeded. The example estimates are 0.0013700000035 OKB for tape-out and 0.0200700000035 OKB for bond deployment including 0.02 OKB of example principal. These are configured gas budgets plus fees and principal. Transistors and optional Container fees are separate.
- The local secret pattern scan covers tracked build files. No credential matches were found. It is a pattern check.
- Foundry 1.9.0 failed before compiling. The official solc binary endpoint also returned curl error 7. No on-chain behavior or actual deployment costs were verified in this build. The unverified optional DeWEB Container step is manual.
- On your machine, import the bundle with `git fetch ./chipsla-build.bundle main` and `git reset --mixed FETCH_HEAD` from the current unborn main branch. Install or make Solidity 0.8.30 available to Forge, run local Foundry tests and the opt-in read-only fork smoke test in README, then review the contract and confirm processor mint terms before any live use.
- Prepare roughly 0.2–0.5 OKB if you choose to proceed with the hackathon deployment, checking actual costs and funded bond principal separately. From your wallet, dry-run and deploy the circuit and bond in separate steps. Record the demo after verifying settlement, publish the repository and site, supply the account and links required by the organizer, and submit the form yourself.

## Verification update — 5 December 2026

- Verified from the supplied seven-commit bundle in a clean Linux checkout. No contract or application logic changed. The previous Windows SVM error was not reproduced or repaired on Windows; the verified workaround on Linux was to pass a standalone, checksum-verified Solidity 0.8.30 binary to Forge 1.7.1 via `--use`. This bypassed Foundry's automatic compiler lookup.
- Node.js 24.22.3: all 8 tests passed and both deployment dry-runs succeeded. No live signing or deploy path ran.
- `forge test --offline --use <solc-0.8.30> --no-match-test testForkReadOnly -vv`: 2 passed, 0 failed. Settlement covered duplicate-signer rejection, two consecutive breaches, duplicate-period rejection, claim reentry blocking and refund at expiry. Credit bounds and monotonicity passed all 256 fuzz runs.
- `CHIPSLA_FORK_TEST=true forge test --use <solc-0.8.30> --no-storage-caching --match-test testForkReadOnly -vv`: 1 passed on the local fork at X Layer block 76,779,498. Processor circuit 2 returned `0x468a` for `eval(0x01234567)`; processor circuit 4 returned a one-byte state and one-byte output for `step`. These are existing TapeOut circuits and the public RPC was used only for reads.
- Cross-checked four generated circuits (two rule tables, each with and without a LATCH) with the [TAP-02 reference evaluator](https://github.com/TapeOutProtocol/TAPs/blob/527477ecb7cf68ee9e86d8292669d57fe1680572/assets/tap-02/reference.py). PASS across 60,006 input/state cases, including byte-for-byte netlist re-encoding, credit rates and next state.
- Still pending: deploy ChipSLA's own circuit and bond, validate real deployment fees and mint conditions, publish the demo, and complete the submission. No private wallet credentials were requested or used; no mainnet transaction, GitHub push, or form submission was made.


## Read-only browser integration - 5 December 2026

- Verified both debit examples through the generated browser UI script against public X Layer RPC on Windows: at block 77,699,590, 7,500 remaining + 2,500 credit returned 10,000 (`0x1027`); at block 77,699,591, 2,500 remaining + 5,000 credit returned 7,500 (`0x4c1d`).
- Confirmed the period 2 button separately in Chrome: chain 196, block 77,699,634, processor `0xF9bBdc7f678eb3A49D338ffAcDaaD9339de50a0F`, circuit 2, input `0xc4098813`, output `0x4c1d`. TLS RPC access and CORS were available.
- Node 24.15.0: 13/13 tests passed with the opt-in live check. Tests cover wrong chain, invalid ABI, inconsistent totals, network failure and stale results after reset.
- The existing circuit checks the simulated debit arithmetic; it does not measure uptime, run the custom SLA circuit on X Layer or move funds. No signing, broadcast, deployment, push or form submission.
