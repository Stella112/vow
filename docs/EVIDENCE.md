# Evidence

Run on 27 and 28 December 2026 on Windows 11 with Rust 1.96.0 and Node 26.4.0. Testnet results are in their own section.

| Claim | Status | Proof |
|---|---|---|
| Reference tests and robot (second version of the kit) pass | TESTED LOCALLY | `cargo test --locked -- --nocapture` in `reference/vow_wallet`: 6 passed, 0 failed. Robot: 20,000 sent, 870 went through, 0 broken |
| Final contract: named attacks, honest flows, sentence, changes, recovery | TESTED LOCALLY | 28 December, with the demo swap added, against the built WASM files (`VOW_WASM`): 69 passed, 0 failed, which is 68 named tests and the robot. The wallet file is unchanged. Before that, `cargo test -p vow-wallet --test it`: 62 named tests passed, 0 failed (the command also runs the robot below, so it counts 63). After the last change (the word "units" in the sentence) they were run again against the final built WASM file with `VOW_WASM`: 62 passed, 0 failed |
| Final contract: 20,000 random attacks with real signature checks | TESTED LOCALLY | 28 December, with swaps among the random requests, against the built files: 1,249 went through, 971 moved money, 156 paid Ada, money landed just before 4,100 times, 1,996 spoiled signatures and none accepted, 0 broken endings. The day before: 1,246 went through, 947 moved money, 152 paid Ada, money landed just before 4,031 times, 2,106 spoiled signatures and none accepted, 0 broken endings. Run again against the final built WASM file: the same counts |
| Each new rule was missing before it was added | TESTED LOCALLY | 8 tests failed on the old logic: salary taken, same number twice, old rules, savings falling too far, and 4 more |
| Contracts build to WASM | TESTED LOCALLY | `stellar contract build` with CLI 30.1.0. Wallet: 38,337 bytes, hash `d6575df2900f1d9d393ad0e9c2d57bcffd16e7f74057ebd6409c6955619bc28d` |
| Fee payer refuses everything but one signed call to a wallet it made | TESTED LOCALLY | `npm run test:unit`: 21 passed, 0 failed (with the amount and signature tests) |
| Judge's flow in real Chrome against testnet | WORKS ON TESTNET, passkey SIMULATED | `npm run test:browser`, 28 December: 20 tests, all passed. 14 passed in the full run. The other 6 were a new test and 5 that failed there: 2 page faults, now fixed, 2 tests that expected Blend to be unknown to a new wallet, and 1 lost connection. All 6 passed when run again. This includes People and apps, Pay a person and Lost phone, with two SIMULATED phones. Links made by the page itself: paid [d3eea253](https://stellar.expert/explorer/testnet/tx/d3eea2534b9b35f24b6df5744779b2eb36e272fd125ceb17542bed5b4ceaaa26), STOPPED [e88fa6f1](https://stellar.expert/explorer/testnet/tx/e88fa6f10f40bb96df8e88d28f68ca91ec430f2e21c57326ad3c4f8a83b84493) |
| Automated accessibility check on the payment, people, apps and lost phone screens | TESTED LOCALLY | axe, WCAG 2.2 AA: no violations on those screens. Also: keyboard only, text at 200%, touch areas of 48 pixels or more. No real screen reader was tried. Not scanned: the scam shop page, the recovery-link screen, adding an app, and the error screens. Keyboard only and large text were tried on the honest payment only |
| Our own voice is given the contract's sentence, and Chrome starts to speak it | TESTED LOCALLY | browser: `honest shop, start to finish`. Nobody has listened to it yet |
| The live copy at https://vow-wallet.duckdns.org | WORKS ON TESTNET, passkey SIMULATED | the judge's tests against the public address, and the People and apps test: 9 in all. 7 passed at once. 2 met our own limit of 6 new wallets a minute, and passed when run again. Paid [8b1f6e2b](https://stellar.expert/explorer/testnet/tx/8b1f6e2bce1ad5e5c89ac17bfc8179cbf7ef8ce88bb5babb4e529e216b873ff9). At most 51 MB of memory used |
| The live copy, 28 December, after the new screens | WORKS ON TESTNET, passkey SIMULATED | 8 tests against the public address, 8 passed: swap and Blend savings, earphones, reading aloud, similar names, a link from another website, both shops. Paid [0f7c5317](https://stellar.expert/explorer/testnet/tx/0f7c5317e16a028b312d21bf97f4df4aba4b3b7abacbea2106082146148f86f1), stopped [6d69ce8b](https://stellar.expert/explorer/testnet/tx/6d69ce8b46e65accf2354ee74dbd39e89ba000f0fad3468a0cc87c19c04637ed), [f0e48d69](https://stellar.expert/explorer/testnet/tx/f0e48d69d30f70f8c8dab90fc62739fdef0d3e5abc813d6cb4d89959b57f412f), [3ee091f1](https://stellar.expert/explorer/testnet/tx/3ee091f101879827df533d9c4d4eb8cda2366870a8dc09fd349727b298bfe13d). The trusted helper was tested on this PC only, with waits of 20 seconds: [bff4e90d](https://stellar.expert/explorer/testnet/tx/bff4e90d28e4e80ccb4a0d8e000b6c22addbe515624787b506f918ba89a0e067) |
| Scams tried on the live copy | STOPPED | [935618ca](https://stellar.expert/explorer/testnet/tx/935618ca50e8e9a378a0be410159644ba391c4f6ad238ee5ac2f7a5f5ebf1e06), [c462af31](https://stellar.expert/explorer/testnet/tx/c462af31e34bb660a1e6eeb6db5983190561a7ee184d4714a6fcc269c33da022), [47df63d2](https://stellar.expert/explorer/testnet/tx/47df63d24507638ab39a33c243a044e7f06b82d728b6f53dcb89c4ea817b803a) |
| Clean folder, following only the README | WORKS ON TESTNET, passkey SIMULATED | `git clone`, `npm ci` (55 s), then setup and start: both sites were up after 4 min 7 s. A wallet made there paid the shop: [5e456518](https://stellar.expert/explorer/testnet/tx/5e456518444300692f3d19597fee18b07cab48d25d972e0b2e665ab574729899) |
| Clean folder again, 28 December, with `npm run demo` | WORKS ON TESTNET, passkey SIMULATED | `git clone`, `npm ci` (22 s), `npm run demo`: both sites were up 5 min 35 s after the start, and a wallet with the swap and Blend was made there |
| Passkey in contract and browser tests | SIMULATED | a software key, and Chrome's virtual passkey |
| Pool in the contract tests | SIMULATED | a pretend pool with the same `submit` and `get_positions` shape as Blend, not Blend |
| The recovery person, if the owner chooses nobody | SIMULATED | one of our own throwaway keys, used by our own test server. The screen says so |

Not covered by the random attacks: adding apps, names and recovery. Those have named tests only.

## Testnet

Made by `npm run testnet`. The passkey is SIMULATED by a software key. The coin VUSD is worth nothing.
The attacks were sent on purpose to show the refusal: an ordinary wallet stops at the failed dry run and sends nothing.

| What | Result | Record |
|---|---|---|
| Owner puts 200 in Demo Savings | successful | [a50d78e1](https://stellar.expert/explorer/testnet/tx/a50d78e1aecfb7f9ef569d6c78cb0d2d62f24519c5d97cd532f041fa4e7f1ad3) |
| Honest: pay Corner Shop 50 | PAID | [8c352de0](https://stellar.expert/explorer/testnet/tx/8c352de0404e463a6be65fb469346a1aa0912249132c48d7afb1bb43db0eeebd) |
| Scam: takes 100 more than the price | STOPPED by the wallet, error 704 = DifferentEnding. Sent on purpose to show the refusal | [4fac3a9a](https://stellar.expert/explorer/testnet/tx/4fac3a9a3de877ec135131c3bf66e4420f1da59efb53d0ca159a4db46649a3ef) |
| Scam: empties the savings | STOPPED by the wallet, error 704 = DifferentEnding. Sent on purpose to show the refusal | [9d8c0abb](https://stellar.expert/explorer/testnet/tx/9d8c0abb4e788243a47809a769a17e76ebcedced172159778f04127cff05b429) |
| Scam: borrows in the owner's name | STOPPED by the wallet, error 704 = DifferentEnding. Sent on purpose to show the refusal | [4b56ccf4](https://stellar.expert/explorer/testnet/tx/4b56ccf4ffc66ac50baf933041f10c3db54f5b4e91b505413c86bfa3b13efacb) |
| Scam: 100 salary lands after the yes and a hidden step takes it | STOPPED by the wallet, error 719 = TooMuchOut. Sent on purpose to show the refusal | [207e580b](https://stellar.expert/explorer/testnet/tx/207e580b9161454cb31d2e85b158f5ac5d2897370d4472e0c08d6213eb9bc766) |
| Scam: the shop's owner switches its code after the yes (real shared code, protocol 28) | STOPPED by the wallet, error 707 = CodeChanged. Sent on purpose to show the refusal | [e427f975](https://stellar.expert/explorer/testnet/tx/e427f975d281d9558bc71f8c57efbfa5fdc1c10d42f775f480d8aea235fcb2a9) |
| Honest: save 50 lumens in Blend | WENT THROUGH | [7979c768](https://stellar.expert/explorer/testnet/tx/7979c7684039d5ca378c2aac5e787e622624fc5c40757ef18e138a339c11dd8e) |
| Real Blend: savings withdrawn to a thief | STOPPED by the wallet, error 704 = DifferentEnding. Sent on purpose to show the refusal | [bcf88910](https://stellar.expert/explorer/testnet/tx/bcf889106ebfcdced4f3497bd3438366376ed0713f489acb81eeefe59e733e5e) |
| Real Blend: loan in the owner's name, money to a thief | STOPPED by the wallet, error 704 = DifferentEnding. Sent on purpose to show the refusal | [5ab5bed3](https://stellar.expert/explorer/testnet/tx/5ab5bed3421501335021a432f5075135f2809dfd79f56cb605a844fc065353c0) |
| Honest: 50 dollars for 100 lumens | WENT THROUGH | [7dddc049](https://stellar.expert/explorer/testnet/tx/7dddc04918e0914b3d9585a5d7be54ec8c7b17b9275bc664a3b2517211fbd167) |
| The price falls by half a percent after the yes | WENT THROUGH, inside the limit | [d223f18c](https://stellar.expert/explorer/testnet/tx/d223f18c7d05e33be5c04626cd7b07f799c44731039f04eab4a9bce426d59280) |
| The price halves after the yes | STOPPED by the wallet, error 704 = DifferentEnding. Sent on purpose to show the refusal | [35dd263d](https://stellar.expert/explorer/testnet/tx/35dd263de1768950b60f27eb7c830cc7dc62543fd0295cb010150cd4308be100) |
| Honest: take 20 of her own lumens out of Blend | WENT THROUGH | [bc3ae35c](https://stellar.expert/explorer/testnet/tx/bc3ae35c2ad228f9dcaba3c7c0a0ceffdefa2896ae7c5dd6aef8d3eb8b1cbd21) |

All are WORKS ON TESTNET. In each attack the owner's money, savings and debt, and the thief's balance, were the same before and after. The Blend rows use Blend's own test pool (`npm run blend`).

**Cost of the honest payment:** 8,371,776 units of work reserved (the network allows 400,000,000), 144 bytes read from disk, 648 bytes written, a transaction of 3,432 bytes, fee 0.0128151 test XLM.

**Names and a lost phone** (`npm run changes`), on a wallet that waits 20 seconds instead of days. The recovery person is SIMULATED.

| Step | Record |
|---|---|
| The owner proposes the name Ada | [430ac4fe](https://stellar.expert/explorer/testnet/tx/430ac4feda41c86babc35b36b8ca0c23cc9a06e3e81c8a19deec3940130b3eb0) |
| Making it count without waiting | refused in the dry run, error 717, nothing sent |
| The owner proposes another name | [93772163](https://stellar.expert/explorer/testnet/tx/93772163732252af0c4dd8e8ef6c76b34ef5c193f86c9a1379915075882b1ef7) |
| The owner cancels that one | [35c5339e](https://stellar.expert/explorer/testnet/tx/35c5339e49bdeb4727492e1b10d529950ae9a9d78812314242ccf6058a54cbc7) |
| After the wait, Ada counts | [522dc75f](https://stellar.expert/explorer/testnet/tx/522dc75f920456c9a750029b8ed94e30fa0851e97eea7443bbcf239e0c497e98) |
| The owner pays Ada | [0f42302c](https://stellar.expert/explorer/testnet/tx/0f42302c3cea74c960ea9e841b486809f784c25e887cc690e3dc5d4bc9a2ea51) |
| The recovery person asks for a new key | [b8c8ba64](https://stellar.expert/explorer/testnet/tx/b8c8ba6468dd2432a98983bed0772dcb78a5e9e4fdf3b8c424b4e267ea3eb665) |
| The old phone stops it | [90b3790f](https://stellar.expert/explorer/testnet/tx/90b3790f6fbb4bbfe339e3b190700f8895e32b8338bb3a55a54d5f87bae57276) |
| The recovery person asks again | [65203784](https://stellar.expert/explorer/testnet/tx/652037848bb3424df488b2425dc4c64e4543dd2f40b39d06fec1415856f22db3) |
| Finishing without waiting | refused in the dry run, error 717, nothing sent |
| After the wait, the new key takes over | [70eea8c5](https://stellar.expert/explorer/testnet/tx/70eea8c5203119223b3b228d8f3417a429da3a6b7941abf9c58838b248c7432a) |
| The old phone tries to pay | refused in the dry run, nothing sent |
| The new phone pays | [2c185d32](https://stellar.expert/explorer/testnet/tx/2c185d326fa0ba7afa615b4adc635c3fb8cb2324a73c450f6d2dbf69f3f94491) |

| Contract | Testnet address |
|---|---|
| wallet | `CBHLWWYKUTR4VXHW5JVBM3MVE3YCYP4BEGT2AX4LWIUQTZSBP55WNOEQ` |
| coin | `CDB2VHONKTORCHKKHWD7LUQUJ7Y2VE6WHIT5LUHFFYPHYSCBEDYFVENL` |
| demo_savings | `CDER45VTS72L622JH7E7Z2Y4BGA5YWPIJH5GNJYKFTTX5ZY2RWQQ3NRK` |
| honest_shop | `CC75UR52AFSO5XUJBUORQABZYYG4DRQQVFHYJPYG3OPELHW47AUWPO66` |
| scam_shop | `CDCVX5PFVU5RKXTNGGAIR2P5YAZN6FXSUYCZ4IMENAVB6QATC57IJGRV` |
| switcher | `CBMF227A62F7GGYXX3KLUUFRQBWEQG27EP6CS7XQKZ4YD7HPXECCA2KQ` |
| switch_shop | `CABUG44C2SLRMJB6XWMYLEIQL4OTO46I7ZD3SD3GWK7X5MDEHYUCSDJV` |
| fake_coin | `CAWN3DBID2WDLFU7225BYTDAK6VGV3F5UBYFLH5S5LKJ6FOKMD33B3SO` |
| wallet that saves in Blend | `CA4WEEWJGFTRPZ6P6NB5EMYXIVU7CPUOK5LQEG26XPOJTTJWSL7JW7HZ` |
| blend_reader | `CBRV2SSTIRKTJENNWXEFXWDHI7VWY67AUWET4CCBIYFWGJPPCFARXOI7` |
| wallet with short waits | `CAONJ4ILI5EFCYFFJCCS3T6QRUYTUCVPHJYRIYNWBCAN5J5E3CO3ZKGC` |

## Holes found while building, and what checks them now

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
| After a lost answer the fee payer could make a second transaction, and the page could say "Stopped" although it had paid | unit: `a used sequence number after a lost answer never makes a second transaction` |
| The old phone's recovery link still worked after the wallet had moved to a new phone | browser: `a lost phone: stopped by the old phone once, then recovered` |
| "Not now" did not stop a recovery, and a late answer could replace a newer wallet | browser: `the recovery link leaves this phone once it is saved, and a strange link is not trusted` |
| A stranger's recovery link looked like your own | same test |
| An unanswered request left "Waiting for Stellar" on the screen for ever | browser: `changes are never called harmless or refused without knowing` |
| A waiting change that could not be read was called harmless | same test |
| Blend savings were spoken as if shares were coins | browser: `scams that reach the ledger are stopped there` (the deposit sentence) |
| The Blend script approved a save without naming the savings, and the recovery script accepted any error as a refusal | both scripts now check this, and were run again |
| On a slow connection, the shop's button could be pressed before it worked, and nothing happened. Found by testing online | browser: `a slow connection: the shop's button waits until it works` |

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
| Blend request types: 2 supply collateral, 3 withdraw collateral, 4 borrow | blend-contracts-v2 `pool/src/pool/actions.rs` |
| Stacks post-conditions, Lighthouse, Truepane, Leash, Previa | the pages linked in the README, read on 27 December 2026 |
| Package versions in BUILD_PROMPT section 6 are the latest | npm registry and crates.io index |
| Hackathon rules page | UNKNOWN. The site refuses automated reading (HTTP 405) |
| `npm audit` reports `axios`, used by the Stellar SDK, as high severity | Our script imports the SDK's standard build, not its separate axios build. Check again before release |
| Cloudflare free plan: 10 ms of CPU for each request, 1 second to start, 50 outside calls | https://developers.cloudflare.com/workers/platform/limits/ |
| Our fee payer needs about 60 to 90 ms of CPU to make a wallet once warm, on this PC with recorded answers. Whether Cloudflare's free plan allows it: UNKNOWN until tried | measured here |
| `ExecutableRefs::set`, `ContractExecutable::ExternalRef`, `deploy_contract` | installed source of `soroban-sdk` 30.1.0: `executable_refs.rs`, `deploy.rs` |
