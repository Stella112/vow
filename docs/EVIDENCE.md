# Evidence

Everything here was run on 27 December 2026 on Windows 11 with Rust 1.96.0. Nothing has run on testnet yet.

| Claim | Status | Proof |
|---|---|---|
| Reference wallet tests pass | TESTED LOCALLY | `cargo test --locked -- --nocapture` in `reference/vow_wallet`: 4 passed, 0 failed |
| Reference robot passes | TESTED LOCALLY | same command in `reference/vow_random_attacks`: 2 passed, 0 failed. 20,000 sent, 924 went through, 0 broken |
| Final contract: named attacks, honest flows, sentence, changes, recovery | TESTED LOCALLY | `cargo test -p vow-wallet -- --nocapture`: 57 named tests passed, 0 failed |
| Same 57 tests against the built WASM file | TESTED LOCALLY | same tests with `VOW_WASM` set to the built file: 57 passed, 0 failed |
| 20,000 random attacks on the final contract, as WASM | TESTED LOCALLY | seeds 2026 to 2033: 20,000 sent, 1,340 went through, 1,061 moved money, 200 paid Ada, 0 broken endings |
| Same 20,000 on the native build | TESTED LOCALLY | same counts |
| Contracts build to WASM | TESTED LOCALLY | `stellar contract build` with CLI 30.1.0. Wallet: 36,407 bytes, hash `01ab95cb986f11f6d32c56b5e4268026273c1e345374ff38873745f8cf46a9dc` |
| Cost of an honest payment | TESTED LOCALLY | 5,996,262 instructions as WASM in the local test host. Not a testnet measurement |
| Passkey in the contract tests | SIMULATED | made by the test with a software key, not by a browser |
| Pool in the contract tests | SIMULATED | a pretend pool with the same `submit` and `get_positions` shape as Blend, not Blend |

Not covered by the random attacks: adding apps, names and recovery. Those have named tests only.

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
