# Evidence

Everything here was run on 27 December 2026 on Windows 11 with Rust 1.96.0 and Node 26.4.0. Testnet results are in their own section.

| Claim | Status | Proof |
|---|---|---|
| Reference tests and robot (second version of the kit) pass | TESTED LOCALLY | `cargo test --locked -- --nocapture` in `reference/vow_wallet`: 6 passed, 0 failed. Robot: 20,000 sent, 870 went through, 0 broken |
| Final contract: named attacks, honest flows, sentence, changes, recovery | TESTED LOCALLY | `cargo test -p vow-wallet --test it`: 62 named tests passed, 0 failed. Same result with `VOW_WASM` set, which runs every VOW contract as its built WASM file |
| Final contract: 20,000 random attacks with real signature checks | TESTED LOCALLY | same command: 1,246 went through, 947 moved money, 152 paid Ada, money landed just before 4,031 times, 2,106 spoiled signatures and none accepted, 0 broken endings. Same counts native and as WASM |
| Each new rule was missing before it was added | TESTED LOCALLY | 8 tests failed on the old logic: salary taken, same number twice, old rules, savings falling too far, and 4 more |
| Contracts build to WASM | TESTED LOCALLY | `stellar contract build` with CLI 30.1.0. Wallet: 38,296 bytes, hash `04fdb3d46b2b8eea696989c55816f47919afe81f458e2b03ce282ffa4ffbaf83` |
| Fee payer refuses everything but one signed call to a wallet it made | TESTED LOCALLY | `npm run test:unit`: 13 passed, 0 failed (with the amount and signature tests) |
| Judge's flow in real Chrome against testnet | WORKS ON TESTNET, passkey SIMULATED | `npm run test:browser`: 7 passed, 0 failed |
| Automated accessibility check on every screen of the payment flow | TESTED LOCALLY | axe, WCAG 2.2 AA: no violations on those screens. Also: keyboard only, text at 200%, touch areas of 48 pixels or more. No real screen reader was tried |
| Passkey in contract and browser tests | SIMULATED | a software key, and Chrome's virtual passkey |
| Pool in the contract tests | SIMULATED | a pretend pool with the same `submit` and `get_positions` shape as Blend, not Blend |
| The recovery person | SIMULATED | one of our own throwaway keys. The page has no recovery screen yet |

Not covered by the random attacks: adding apps, names and recovery. Those have named tests only.

## Testnet

Made by `npm run testnet`. The passkey is SIMULATED by a software key. The coin VUSD is worth nothing.
The attacks were sent on purpose to show the refusal: an ordinary wallet stops at the failed dry run and sends nothing.

| What | Result | Record |
|---|---|---|
| Owner puts 200 in Demo Savings | successful | [65e88b55](https://stellar.expert/explorer/testnet/tx/65e88b553631bf91777114bad350d1100e4c615d02004b226604b0e86950fda4) |
| Honest: pay Corner Shop 50 | PAID | [0cabf2c4](https://stellar.expert/explorer/testnet/tx/0cabf2c477562ce91b5da172ee2da398cd3a11a8444a1f750cb22b225c5b7aac) |
| Scam: takes 100 more than the price | STOPPED by the wallet, error 704 = DifferentEnding. Sent on purpose to show the refusal | [b33e6cba](https://stellar.expert/explorer/testnet/tx/b33e6cbae63c78c11fa9d3f763c5003f1b25470b48cdc1abc68f7748c238a25d) |
| Scam: empties the savings | STOPPED by the wallet, error 704 = DifferentEnding. Sent on purpose to show the refusal | [88e53b9d](https://stellar.expert/explorer/testnet/tx/88e53b9dfd35f04662e8a73c91ceac7dd5f4b0e75fdc9fae7d424045eeb0e234) |
| Scam: borrows in the owner's name | STOPPED by the wallet, error 704 = DifferentEnding. Sent on purpose to show the refusal | [a3e9f571](https://stellar.expert/explorer/testnet/tx/a3e9f5711686a8071b3a8e5ab663edf876707335de3ca98e6089b1209644cdb0) |
| Scam: 100 salary lands after the yes and a hidden step takes it | STOPPED by the wallet, error 719 = TooMuchOut. Sent on purpose to show the refusal | [1fc21ab8](https://stellar.expert/explorer/testnet/tx/1fc21ab89acf20ffe3999d7246069501df1d388c66298472e47c2b2da8e3af4c) |
| Scam: the shop's owner switches its code after the yes (real shared code, protocol 28) | STOPPED by the wallet, error 707 = CodeChanged. Sent on purpose to show the refusal | [36ce4ee5](https://stellar.expert/explorer/testnet/tx/36ce4ee5f8dc67a6d5e08a02a45a8c785d3a537cd52512c60b905c68b84ea0e0) |

All are WORKS ON TESTNET. In each attack the owner's money, savings and debt, and the thief's balance, were the same before and after.

**Cost of the honest payment:** 8,360,153 units of work reserved (the network allows 400,000,000), 144 bytes read from disk, 648 bytes written, a transaction of 3,432 bytes, fee 0.0126983 test XLM.

| Contract | Testnet address |
|---|---|
| wallet | `CBE22URPYWQOUWYLD3CGCCWV674IJXMBRO5HSB2B5XXIGZ45U6YMMKXO` |
| coin | `CDB2VHONKTORCHKKHWD7LUQUJ7Y2VE6WHIT5LUHFFYPHYSCBEDYFVENL` |
| demo_savings | `CBYUOWNV2ORCHSDDAYWE34WRBKZUIZ6QQBR4BJNWZMIKKQX6DLHCYNK5` |
| honest_shop | `CCQMAIOS4RLBEYKUR7VYIELCM3PVUAFLEACSUZF2L7LMDXLJAORM2NTC` |
| scam_shop | `CB4YVXRJLM2JHPKICX6B3EQH5N4IQWAF4OHPACX4KY55LQNU4JYZECLI` |
| switcher | `CBAITA4OEEX543WYIS5PWAYNMM3ILLHPVONX7VBVY46ZUNWOLEDLT6YQ` |
| switch_shop | `CAOKPF53RW7VXROJF33E4YETFY7V6LDFWURKFNHQPBZV6CGABZ2ER345` |
| fake_coin | `CAWN3DBID2WDLFU7225BYTDAK6VGV3F5UBYFLH5S5LKJ6FOKMD33B3SO` |

## Holes found while building, each with a test that failed first

| Hole | Test |
|---|---|
| A coin added as "not a coin" would go unwatched | `changes::dangerous_apps_are_refused_at_the_door` |
| The page could say "Nothing was paid" while a payment was under way | browser: `while waiting, and when an answer is lost` |
| After a lost answer and a second tap, the page could say "Your money is safe" although it had paid | same test |
| Two customers at once shared one fee account, and Stellar dropped one payment | browser run failed; now `eight fee accounts take turns` |
| A broken shop was reported as "the wallet refused it" | browser: `awkward devices and apps` |
| A phone clock 20 seconds fast blocked every payment | same test |
| "Hear" buttons were silent for screen reader users | same test |
| Blocked browser storage led to endless new wallets | browser: `a browser that cannot remember does not make wallets` |
| Strangers could reset the fee payer's limits, or lock others out | unit: `many visitors cannot reset the limit for everybody`, `bad requests do not use up the limit for everybody` |
| A stranger's copy of the wallet could spend our fee money | unit: `refuses everything that is not one signed call to a wallet` |
| The 12-digit code of an unknown payee could be matched by trying addresses. Now 20 digits | `sentence::a_stranger_is_called_somebody_new` |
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
| Cloudflare free plan: 10 ms of CPU for each request, 1 second to start, 50 outside calls | https://developers.cloudflare.com/workers/platform/limits/ |
| Drag and drop takes a `_worker.js` file, not a `functions` folder | https://developers.cloudflare.com/pages/get-started/direct-upload/ |
| Our fee payer needs about 60 to 90 ms of CPU to make a wallet once warm, on this PC with recorded answers. Whether Cloudflare's free plan allows it: UNKNOWN until tried | measured here |
| `ExecutableRefs::set`, `ContractExecutable::ExternalRef`, `deploy_contract` | installed source of `soroban-sdk` 30.1.0: `executable_refs.rs`, `deploy.rs` |
