# Evidence

Everything here was run on 27 December 2026 on Windows 11 with Rust 1.96.0. Testnet results are in their own section.

| Claim | Status | Proof |
|---|---|---|
| Reference wallet tests pass | TESTED LOCALLY | `cargo test --locked -- --nocapture` in `reference/vow_wallet`: 4 passed, 0 failed |
| Reference robot passes | TESTED LOCALLY | same command in `reference/vow_random_attacks`: 2 passed, 0 failed. 20,000 sent, 924 went through, 0 broken |
| Final contract: named attacks, honest flows, sentence, changes, recovery | TESTED LOCALLY | `cargo test -p vow-wallet -- --nocapture`: 57 named tests passed, 0 failed |
| Same 57 tests with every VOW contract as its built WASM file | TESTED LOCALLY | same tests with `VOW_WASM` set to the folder `target/wasm32v1-none/release` (full path): 57 passed, 0 failed |
| 20,000 random attacks, every VOW contract as WASM | TESTED LOCALLY | seeds 2026 to 2033: 20,000 sent, 1,340 went through, 1,061 moved money, 200 paid Ada, 0 broken endings |
| Same 20,000 on the native build | TESTED LOCALLY | same counts |
| Contracts build to WASM | TESTED LOCALLY | `stellar contract build` with CLI 30.1.0. Wallet: 36,407 bytes, hash `01ab95cb986f11f6d32c56b5e4268026273c1e345374ff38873745f8cf46a9dc` |
| Cost of an honest payment | TESTED LOCALLY | 5,996,262 instructions as WASM in the local test host. The testnet honest payment had a limit of 8,126,782 of the 400,000,000 allowed |
| Passkey in the contract tests | SIMULATED | made by the test with a software key, not by a browser |
| Pool in the contract tests | SIMULATED | a pretend pool with the same `submit` and `get_positions` shape as Blend, not Blend |

Not covered by the random attacks: adding apps, names and recovery. Those have named tests only.

## Testnet

Made by `npm run testnet` on 27 December 2026. The passkey is SIMULATED by a software key. The coin VUSD is worth nothing.

| What | Status | Result | Link |
|---|---|---|---|
| Setup: Owner puts 200 in Demo Savings | WORKS ON TESTNET | successful | https://stellar.expert/explorer/testnet/tx/a9982e30202e6758089a0cc0a201f1183b4aaec8a79e21595f422da61a7ba6c2 |
| Honest: pay Corner Shop 50 | WORKS ON TESTNET | PAID | https://stellar.expert/explorer/testnet/tx/9e89014291448c18e13c8175061f12b6960fc82adf19f6080749cb20a93dd0e7 |
| Scam: takes 100 more than the price | WORKS ON TESTNET | STOPPED by the wallet, Error(Contract, #704) = DifferentEnding | https://stellar.expert/explorer/testnet/tx/5d07c8dec39d1eea70c6006f67350de4c8e9595f1a17c2f0dfe4be1fc613e29f |
| Scam: empties the savings | WORKS ON TESTNET | STOPPED by the wallet, Error(Contract, #704) = DifferentEnding | https://stellar.expert/explorer/testnet/tx/158402650ab0023766a1c8623810c020660505ed5940b07cd5bc7cef4c76bf96 |
| Scam: borrows in the owner's name | WORKS ON TESTNET | STOPPED by the wallet, Error(Contract, #704) = DifferentEnding | https://stellar.expert/explorer/testnet/tx/c911190a72a2b7ac556797adb1fa39708b08eda70a4578b1b4a8bbc0b6867db8 |

In each attack the owner's money, savings and debt, and the thief's balance, were the same before and after.
Checked a second way: Horizon reports the two honest transactions as successful and the three attacks as failed, and stellar.expert reports the same code hash as our build for all four VOW contracts.

**How the refused transactions got links.** A dry run of a refused payment fails, so a normal wallet would never send it. To put the refusal on the ledger, the script sizes each attack with a dry run whose ending allows the theft, never sends that one, and sends the same steps with the ending the owner approved.

| Contract | Testnet address |
|---|---|
| wallet | `CBYXTCMZUN4BRH3XGP6K6NQ2WHQLQUAFHNMYW33KSATK4HRM5BWBQQMD` |
| coin | `CDB2VHONKTORCHKKHWD7LUQUJ7Y2VE6WHIT5LUHFFYPHYSCBEDYFVENL` |
| demo_savings | `CAABP2E6TTHVOO735M6DLOQZPXZ555AA4TYIGFBQLH4WMR2ELV674MXT` |
| honest_shop | `CC46GH56DZ7BBAXIA6KV2FWDOBGE4E6TX4CGQYJEZZIY6KU6JPTBN4UC` |
| scam_shop | `CAW52RJ64HMR2753KRHKXUWLOF2CIQ7QLDTRSPNAJO7FAQC6SDHR7VJT` |

## Holes found while building, each with a test that failed first

| Hole | Test |
|---|---|
| A coin added as "not a coin" would go unwatched | `changes::dangerous_apps_are_refused_at_the_door` |
| A coin's error 10 looked like our error 10 | `attacks::not_enough_money_is_not_our_reason` |

## Sources checked

| Fact | Source |
|---|---|
| Testnet runs protocol 30 | `getNetwork` on https://soroban-testnet.stellar.org |
| `executable`, `extend_ttl`, `InvokerContractAuthEntry`, `Context`, `secp256r1_verify` | installed source of `soroban-sdk` 30.1.0: `address.rs`, `storage.rs`, `auth.rs`, `crypto.rs` |
| SDK 30 needs Stellar CLI 30 to build | `soroban-sdk` 30.1.0 `build.rs` |
| Coin error numbers | `soroban-env-host` 30.0.1 `builtin_contracts/contract_error.rs` |
| New signature type and payload | https://stellar.github.io/js-stellar-sdk/migration/protocol-27-soroban-auth/ |
| Blend `get_positions`, `submit`, `claim`, `get_admin` | https://github.com/blend-capital/blend-contracts-v2 `pool/src/contract.rs`, `pool/src/pool/user.rs` |
| Blend testnet pool `CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF` exists, code hash equals `lendingPoolV2` in blend-utils | https://api.stellar.expert/explorer/testnet/contract/ + the address |
| Package versions in BUILD_PROMPT section 6 are the latest | npm registry and crates.io index |
| Hackathon rules page | UNKNOWN. The site refuses automated reading (HTTP 405) |
| `npm audit` reports `axios`, used by the Stellar SDK, as high severity | Our script imports the SDK's standard build, not its separate axios build. Check again before release |
