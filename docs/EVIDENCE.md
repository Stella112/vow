# Evidence

Run on 27 and 28 December 2026 on Windows 11 with Rust 1.96.0 and Node 26.4.0. Testnet results are in their own section.

| Claim | Status | Proof |
|---|---|---|
| Reference tests and robot (second version of the kit) pass | TESTED LOCALLY | `cargo test --locked -- --nocapture` in `reference/vow_wallet`: 6 passed, 0 failed. Robot: 20,000 sent, 870 went through, 0 broken |
| Final contract: named attacks, honest flows, sentence, changes, recovery, swaps, two owners | TESTED LOCALLY | 28 December, against the built WASM file (`VOW_WASM`): `cargo test -p vow-wallet --test it`, 79 passed, 0 failed, which is 78 named tests and the robot |
| Final contract: 20,000 random attacks with real signature checks | TESTED LOCALLY | 28 December, against the built file, half of the wallets with two owners: 1,242 went through (619 approved by two owners), 954 moved money, 141 paid Ada, money landed just before 4,083 times, 2,000 spoiled signatures and none accepted, 0 broken endings |
| Each new rule was missing before it was added | TESTED LOCALLY | 8 tests failed on the old logic: salary taken, same number twice, old rules, savings falling too far, and 4 more |
| Contracts build to WASM | TESTED LOCALLY | `stellar contract build` with CLI 30.1.0. Wallet: 39,675 bytes, hash `a9b4f7c2282a61188fc2d3ea10ada40b0ba324d31b4464bd2aae99c67b70ba5a` |
| The README's one command in an empty folder | WORKS ON TESTNET, passkey SIMULATED | 28 December, a fresh clone of the branch at `abecd64`, `npm ci`, then `npm run demo`: both sites up after 573 seconds in all. Then, in a private window as wide as a phone: "Rob them both" twice in a row ([robbed](https://stellar.expert/explorer/testnet/tx/323ff0d47b93d0a5a29ec88cc762985596495651dd87e2676aed3f40ed549628) and [stopped](https://stellar.expert/explorer/testnet/tx/e91dd1b5ace477da888a7dff950e5ad38fc68f6306744b93d1a12064392d733c), [robbed](https://stellar.expert/explorer/testnet/tx/ec9b94d348efd2a6b0c2406eff829d0af938b080ac63da6591402cba20d824e3) and [stopped](https://stellar.expert/explorer/testnet/tx/ba7ae286f52956ae5c8dd984c60f99308b7edd3a017b24b07d08d5102457c671)), a new wallet, and [a payment](https://stellar.expert/explorer/testnet/tx/f3bdeaa9efe9b444e3e0c6cc7557bed06edff56445e526d8e4170fa02dc8fba0) |
| Fee payer refuses everything but one signed call to a wallet it made | TESTED LOCALLY | 28 December, `npm run test:unit`: 65 passed, 0 failed (all unit tests) |
| The README's one command in an empty folder, with the new screens | WORKS ON TESTNET, passkey SIMULATED | 28 December, a fresh clone at `2f13888`: `npm ci`, then `npm run demo`, both sites up 496 seconds later. As wide as a phone: "Rob them both" twice in a row ([robbed](https://stellar.expert/explorer/testnet/tx/7f73dbd94f8a2f85aabdda587a4b44bb4c27e476d50e42d405c929eab2c864c7), [stopped](https://stellar.expert/explorer/testnet/tx/70531dec24e4aea303c749d22fb10208a01ab6565290c54f372ec1ef72f1f4a3)), a new wallet and a payment with its receipt ([paid](https://stellar.expert/explorer/testnet/tx/1e0d59501ee7993571f76c3b7eab5339f56e6ac4662f222dfca50975924138f4)). Our check script then opened the loan page in a wrong way and stopped. Put right, and started again in the same folder with `npm start`: all of it again, and the loan page twice ([still owed](https://stellar.expert/explorer/testnet/tx/1cec7a363f51a2dd37ddbba48ad6bc4656c1553b3b4de277150362b13f9efdbe), [refused](https://stellar.expert/explorer/testnet/tx/63d352f679200698eae7ff304156fca8ce49807c74fb3d2ec44834657cb12519)) |
| Every screen in real Chrome against testnet, with the four choices, the receipt, the loans and the loan page | WORKS ON TESTNET, passkeys and demo approvals SIMULATED | 28 December, on the final code, `npx playwright test --workers=4`: 39 tests, **37 passed, 2 failed** (11.2 minutes). Both were run again and passed. One test expected 7 whole days in "Choose a day", but Stellar keeps exactly 7 days, so in the last hour before midnight only 6 are whole, and the page was right. In the other, Chrome ran out of resources for one request: our computer had about 1 GB of memory left. The full run before it, before the repairs of the second attack review, also had 37 passed and 2 failed, with two other tests, and both passed when run twice more. One had measured the contrast of a line while it faded in (below). In the other, Chrome did not carry out a press on a button within a minute, and we do not know why. So each of the 39 tests has passed on the final code, but no single run had all 39. Examples from these runs: [paid](https://stellar.expert/explorer/testnet/tx/eab84e77b695357542f869debfee0626fd7dda6423c21cd74d810073ce11c643), [stopped](https://stellar.expert/explorer/testnet/tx/ff724ccfdfe2eca305673fea3b2004e37bc4a08412e04b61388e4802636c241c), [ordinary wallet robbed](https://stellar.expert/explorer/testnet/tx/65d39c76493097d4a4066596f0c9fc9b4878f543f2643f326c16726e90ba383d), [the same scam stopped in VOW](https://stellar.expert/explorer/testnet/tx/458262eeedc2c10bdd2014eff9f6c4aa10cf294674b5ec4ed5bf550d7873eb14), [loan still owed](https://stellar.expert/explorer/testnet/tx/ae444690ef18671b293136880743aab7a14c1c5958a70b10fc609a99898f4997), [the same payment refused](https://stellar.expert/explorer/testnet/tx/2b13ba4704fb9284d6be93767dc115dce8e6c4eac5b49e6a19373e222919f6c9) |
| Accessibility check (axe, WCAG 2.2 AA) and keyboard only on Home, Pay, Savings and loans, the receipt and the loan page | TESTED LOCALLY | `judge.spec.ts`, `loan.spec.ts` and `still-there.spec.ts`, 28 December. No violations left. By keyboard only: from Home to Pay, the shop's payment, borrowing and closing a loan, and the loan page. No real screen reader was tried |
| Every screen in real Chrome against testnet, at commit `835f84f` | WORKS ON TESTNET, passkeys and demo approvals SIMULATED | 28 December, `npx playwright test --workers=4`: **36 passed, 0 failed** (10.4 minutes). It took four full or partial runs today to get there. Run 1: 30 passed, 4 failed, all four explained and fixed. Run 2: 29 passed, 7 failed: 4 because our internet connection dropped, 3 because our server's limits for one address were too tight. Run 3, only the affected files: 12 passed, 3 failed: the same limit again, and one wrong test (below). Run 4: all passed. From that run: [paid](https://stellar.expert/explorer/testnet/tx/d64cf331326f661edfc0709be7a7736e96d226b3f44c80f31f78ff536ac05dd0), [ordinary wallet robbed](https://stellar.expert/explorer/testnet/tx/290def4766b9373caca49aa07b3a5910f4dcec23b875f06910bbaefe39201857), [the same scam stopped in VOW](https://stellar.expert/explorer/testnet/tx/0a0271ac23731c0ce2668ee6b2f455c47ebef33d715d1d30621488fda7c61797), [terrible price stopped](https://stellar.expert/explorer/testnet/tx/23d705c1cb8ff88be5d66dff306357413a34a7f0182344c29cd692140d609f24) |
| The live site at commit `835f84f`, tested right after it was published | WORKS ON TESTNET, passkeys and demo approvals SIMULATED | 28 December, the browser tests against the public address: 28 passed, 7 failed, 1 skipped (7.9 minutes). The 7 need our local test server with its 20-second waits, and the live site waits real days (5 in `changes`, `more.spec:153`, `team.spec:170`). None showed a fault of the live site |
| Checks on GitHub | they ran and passed | 28 December, [run 52379507058](https://github.com/Stella112/vow/actions/runs/52379507058): web, contracts, random attacks, rebuild |
| The contract files built on GitHub are the same as ours | **NO for 2 of 12** | the same run. `vow_wallet.wasm` built there is `cbcb978e2b307fc7d00def7f5fb176e17f3c38f868a2b01538a00a9bb758ac6e`, the deployed one is `a9b4f7c2…`. `vow_demo_feed.wasm` differs too. Why: UNKNOWN. So we show no "built from this public code" badge |
| `web/kit/ending.ts` builds the same bytes as real payments | TESTED LOCALLY | `tests/web/kit.test.ts`: four payments that are on Stellar, compared byte by byte |
| On real Blend, a payment that leaves any debt is refused, and closing the loan leaves exactly 0 | WORKS ON TESTNET, passkey SIMULATED | 28 December, `npm run loan`, saved in `deployments/loan.json`. Refused with 704: [d28ca91a](https://stellar.expert/explorer/testnet/tx/d28ca91a274d47c94c5dbade6d9314872811dc985d4364dedc46821234d915b9). Closed at 0 shares of debt: [7d7fb5a9](https://stellar.expert/explorer/testnet/tx/7d7fb5a93f2515215351825a216a37823b8c93f352562f773a634b2d7ea61e1b). With only a spending limit the same 100 were paid, and a debt of 0.0001089 units (0.0005572 lumens) stayed: [92d93f43](https://stellar.expert/explorer/testnet/tx/92d93f43e63a1e9bbc0d2dc547ec1895bb32631c85cf960d0e19d293f50e3d50). Also in Chrome with a new wallet: `loan.spec.ts` |
| "The payment worked. The loan is still there." | WORKS ON TESTNET, approvals SIMULATED | 28 December, `still-there.spec.ts`: still owed [db334e2e](https://stellar.expert/explorer/testnet/tx/db334e2e7bfd7265549502f9460857ae07d4b6a28c3e3b837b43cc132bd0b9e4), refused [081223ac](https://stellar.expert/explorer/testnet/tx/081223ac23ebf18843a45e9055f79fe4404ea5874dc83b511ba9b668bec15987) |
| Receipt under a payment | WORKS ON TESTNET, passkey SIMULATED | unit: receipts of 11 recorded refusals and one recorded payment that closed a loan, and records that somebody has tampered with. Browser, `judge.spec.ts` and `more.spec.ts`: an honest payment, three refused scams, and a hidden balance, where the receipt waits for a press |
| Accessibility check (axe, WCAG 2.2 AA) and keyboard only on the screens of 28 December | TESTED LOCALLY | in the run at `835f84f`: "Same scam. Two wallets.", "Be the thief", "Read my day" and the assistant page. No violations found. No real screen reader was tried |
| Two owners in real Chrome against testnet | WORKS ON TESTNET, passkeys SIMULATED | 28 December, `npm run test:browser`: 25 different tests, all passed on the final contract. In the full run 22 of 24 passed. One failure met our own limit of 6 new wallets a minute, so the tests with two owners now have their own local server. The other was a test that spoiled the wrong part of a request: the phone was safe, but gave another reason. It was replaced by two harder ones, and all 6 passed. Both approve [55d09f71](https://stellar.expert/explorer/testnet/tx/55d09f71cbef61ba0f5b0e340b36fe7323ba0169cc5217f1d59c6b3ad8c2ac54), a theft stopped after both approved [2a9e3cc7](https://stellar.expert/explorer/testnet/tx/2a9e3cc784aaca8d970e7a78e32d982c5a9c65bcc4659a0ee1af141ed4e5747a) |
| Judge's flow in real Chrome against testnet, with the contract before two owners were added | WORKS ON TESTNET, passkey SIMULATED | `npm run test:browser`, 28 December: 20 tests, all passed. 14 passed in the full run. The other 6 were a new test and 5 that failed there: 2 page faults, now fixed, 2 tests that expected Blend to be unknown to a new wallet, and 1 lost connection. All 6 passed when run again. This includes People and apps, Pay a person and Lost phone, with two SIMULATED phones. Links made by the page itself: paid [d3eea253](https://stellar.expert/explorer/testnet/tx/d3eea2534b9b35f24b6df5744779b2eb36e272fd125ceb17542bed5b4ceaaa26), STOPPED [e88fa6f1](https://stellar.expert/explorer/testnet/tx/e88fa6f10f40bb96df8e88d28f68ca91ec430f2e21c57326ad3c4f8a83b84493) |
| Automated accessibility check on the payment, people, apps and lost phone screens | TESTED LOCALLY | axe, WCAG 2.2 AA: no violations on those screens. Also: keyboard only, text at 200%, touch areas of 48 pixels or more. No real screen reader was tried. Not scanned: the scam shop page, the recovery-link screen, adding an app, and the error screens. Keyboard only and large text were tried on the honest payment only |
| Our own voice is given the contract's sentence, and Chrome starts to speak it | TESTED LOCALLY | browser: `honest shop, start to finish`. Nobody has listened to it yet |
| The live copy, 27 December | WORKS ON TESTNET, passkey SIMULATED | the judge's tests against the public address, and the People and apps test: 9 in all. 7 passed at once. 2 met our own limit of 6 new wallets a minute, and passed when run again. Paid [8b1f6e2b](https://stellar.expert/explorer/testnet/tx/8b1f6e2bce1ad5e5c89ac17bfc8179cbf7ef8ce88bb5babb4e529e216b873ff9). At most 51 MB of memory used |
| The live copy, 28 December, after the new screens | WORKS ON TESTNET, passkey SIMULATED | 8 tests against the public address, 8 passed: swap and Blend savings, earphones, reading aloud, similar names, a link from another website, both shops. Paid [0f7c5317](https://stellar.expert/explorer/testnet/tx/0f7c5317e16a028b312d21bf97f4df4aba4b3b7abacbea2106082146148f86f1), stopped [6d69ce8b](https://stellar.expert/explorer/testnet/tx/6d69ce8b46e65accf2354ee74dbd39e89ba000f0fad3468a0cc87c19c04637ed), [f0e48d69](https://stellar.expert/explorer/testnet/tx/f0e48d69d30f70f8c8dab90fc62739fdef0d3e5abc813d6cb4d89959b57f412f), [3ee091f1](https://stellar.expert/explorer/testnet/tx/3ee091f101879827df533d9c4d4eb8cda2366870a8dc09fd349727b298bfe13d). The trusted helper was tested on this PC only, with waits of 20 seconds: [bff4e90d](https://stellar.expert/explorer/testnet/tx/bff4e90d28e4e80ccb4a0d8e000b6c22addbe515624787b506f918ba89a0e067) |
| The live copy, 28 December, with two owners | WORKS ON TESTNET, passkeys SIMULATED | 7 different tests against the public address, all passed: two owners pay, two attacks on the request between their phones, a theft stopped after both approved, a link from another website, both shops. Both approve [e6f26e87](https://stellar.expert/explorer/testnet/tx/e6f26e8746d342220f6d3961f5458e6c3818a9e5f720d4fe4cd51b60b3af73bc), stopped [b87581ff](https://stellar.expert/explorer/testnet/tx/b87581ff5d64fbbc9ee1cc40895e8cc74664a4eb4aebb65327afede332af2295), honest shop [d7b246fc](https://stellar.expert/explorer/testnet/tx/d7b246fce46d6810009f46f8a3f5bb28f1f2a7111a5e5332dd6b94ce76ab2aa2), scams stopped [f24272e9](https://stellar.expert/explorer/testnet/tx/f24272e94610d887e2d8b351d135643f9a7a2b33b345d9947624dad3f2e03d82), [6bcecfd4](https://stellar.expert/explorer/testnet/tx/6bcecfd420318d3e226b742d2c3895fde49a3f5d38661152fc2eda97da6ba2d7), [79ddae13](https://stellar.expert/explorer/testnet/tx/79ddae13ad04c81be07bf958eb48a4195d80a300de1d6f871a9bc891274d5cba). A wallet from before the update shows "Your wallet is too old". Names and a lost phone with two owners were tested on this PC only, with waits of 20 seconds |
| Scams tried on the live copy | STOPPED | [935618ca](https://stellar.expert/explorer/testnet/tx/935618ca50e8e9a378a0be410159644ba391c4f6ad238ee5ac2f7a5f5ebf1e06), [c462af31](https://stellar.expert/explorer/testnet/tx/c462af31e34bb660a1e6eeb6db5983190561a7ee184d4714a6fcc269c33da022), [47df63d2](https://stellar.expert/explorer/testnet/tx/47df63d24507638ab39a33c243a044e7f06b82d728b6f53dcb89c4ea817b803a) |
| Clean folder, following only the README | WORKS ON TESTNET, passkey SIMULATED | `git clone`, `npm ci` (55 s), then setup and start: both sites were up after 4 min 7 s. A wallet made there paid the shop: [5e456518](https://stellar.expert/explorer/testnet/tx/5e456518444300692f3d19597fee18b07cab48d25d972e0b2e665ab574729899) |
| Clean folder again, 28 December, with `npm run demo` | WORKS ON TESTNET, passkey SIMULATED | `git clone`, `npm ci` (22 s), `npm run demo`: both sites were up 5 min 35 s after the start, and a wallet with the swap and Blend was made there |
| Price check contract: honest, terrible, old, disagreeing, silent and misused feeds | TESTED LOCALLY | 28 December, against the built files: `cargo test -p vow-fair-price --test it`, 9 passed, 0 failed |
| Family recovery contract: one helper, a stranger, the same helper twice, no real signature, anything but recovery | TESTED LOCALLY | 28 December, against the built files: `cargo test -p vow-family --test it`, 9 passed, 0 failed. Stellar's local test tool cannot hand a contract real delegated signatures, so that part is shown on testnet |
| Passkey in contract and browser tests | SIMULATED | a software key, and Chrome's virtual passkey |
| Pool in the contract tests | SIMULATED | a pretend pool with the same `submit` and `get_positions` shape as Blend, not Blend |
| The recovery person, if the owner chooses nobody | SIMULATED | one of our own throwaway keys, used by our own test server. The screen says so |

Not covered by the random attacks: adding apps, names and recovery. Those have named tests only.

## Testnet

Made by `npm run testnet`. The passkey is SIMULATED by a software key. The coin VUSD is worth nothing.
The attacks were sent on purpose to show the refusal: an ordinary wallet stops at the failed dry run and sends nothing.

| What | Result | Record |
|---|---|---|
| Owner puts 200 in Demo Savings | successful | [052e0a35](https://stellar.expert/explorer/testnet/tx/052e0a352e847078ff33ab17455d6007c5554e1422c48d85541860a069727b97) |
| Honest: pay Corner Shop 50 | PAID | [ed441f0d](https://stellar.expert/explorer/testnet/tx/ed441f0ddceda1e33cb8e4d4b5d57c767b2d75749022f5aaebd594679df5a8ca) |
| Scam: takes 100 more than the price | STOPPED by the wallet, error 704 = DifferentEnding. Sent on purpose to show the refusal | [6b59efba](https://stellar.expert/explorer/testnet/tx/6b59efbabaf52bc7ef28a84dd76ae3ec404989c1541a07f43d83707cf128e19d) |
| Scam: takes 100 of the 200 dollars in savings | STOPPED by the wallet, error 704 = DifferentEnding. Sent on purpose to show the refusal | [40aee7b6](https://stellar.expert/explorer/testnet/tx/40aee7b6dc4c9667f9260008f3e5c8450037234c6bc0ba6a8045c5df35d4f3b2) |
| Scam: borrows in the owner's name | STOPPED by the wallet, error 704 = DifferentEnding. Sent on purpose to show the refusal | [36ef73cb](https://stellar.expert/explorer/testnet/tx/36ef73cbc5e0722ffd81f291d7eae8ab891bb845797cf19f90111b6769df0c67) |
| Scam: 100 salary lands after the yes and a hidden step takes it | STOPPED by the wallet, error 719 = TooMuchOut. Sent on purpose to show the refusal | [d7f052f3](https://stellar.expert/explorer/testnet/tx/d7f052f354db835bac44d34dc059b54638ba71b6266721e620a17a2ac7149af0) |
| Scam: the shop's owner switches its code after the yes (real shared code, protocol 28) | STOPPED by the wallet, error 707 = CodeChanged. Sent on purpose to show the refusal | [ebc9395f](https://stellar.expert/explorer/testnet/tx/ebc9395fdf367ec212217fe1da29cc67e4bd631ab0b2f45f73c73d87d26dda5c) |
| Honest: save 50 lumens in Blend | WENT THROUGH | [1fa01653](https://stellar.expert/explorer/testnet/tx/1fa0165374384fa7ad91aacb20c70c9d6cb9c4bb6c7727448b634b84321a76f5) |
| Real Blend: savings withdrawn to a thief | STOPPED by the wallet, error 704 = DifferentEnding. Sent on purpose to show the refusal | [a176b47f](https://stellar.expert/explorer/testnet/tx/a176b47f200352dfc028a6d1f0e24da14389ee43dab6650df9ce08f26c1a7623) |
| Real Blend: loan in the owner's name, money to a thief | STOPPED by the wallet, error 704 = DifferentEnding. Sent on purpose to show the refusal | [58b6ed41](https://stellar.expert/explorer/testnet/tx/58b6ed411bc2923f10b83fd102696fc2b0039c7fe87b5e6db401cfd043e02bc3) |
| Honest: 50 dollars for 100 lumens | WENT THROUGH | [69824caa](https://stellar.expert/explorer/testnet/tx/69824caabb90d8e9088a26e8d59a6bb26c64823c513b36a0408bd8ec4df180b8) |
| The price falls by half a percent after the yes | WENT THROUGH, inside the limit | [d69b5775](https://stellar.expert/explorer/testnet/tx/d69b5775ed738d8e385d009a6965159d3c667659c6e70f6943719718b9aed0e5) |
| The price halves after the yes | STOPPED by the wallet, error 704 = DifferentEnding. Sent on purpose to show the refusal | [5b09c1c0](https://stellar.expert/explorer/testnet/tx/5b09c1c096c5747eaf91fb5ab9eb56ac91b2fe2a93d680433b178f83f7eb6fe3) |
| Honest: take 20 of her own lumens out of Blend | WENT THROUGH | [e170eccc](https://stellar.expert/explorer/testnet/tx/e170eccc78cf6500bfecf5c5420a4cb2b50d04caade3f4ef93ba0629e98aa0fd) |

All are WORKS ON TESTNET. In each attack the owner's money, savings and debt, and the thief's balance, were the same before and after. The Blend rows use Blend's own test pool (`npm run blend`).

**Cost of the honest payment:** 8,438,315 units of work reserved (the network allows 400,000,000), 144 bytes read from disk, 648 bytes written, a transaction of 3,468 bytes, fee 0.0197547 test XLM.

**Names and a lost phone** (`npm run changes`), on a wallet that waits 20 seconds instead of days. The recovery person is SIMULATED.

| Step | Record |
|---|---|
| The owner proposes the name Ada | [f671daf0](https://stellar.expert/explorer/testnet/tx/f671daf094925b505987485436c91be4d6217ae8c65cee7f3284c83a59f5bcca) |
| Making it count without waiting | refused in the dry run, error 717, nothing sent |
| The owner proposes another name | [a0689273](https://stellar.expert/explorer/testnet/tx/a0689273e6048932e07db5a56259d07b4d7e2532989b53928f378f7cfc5bc657) |
| The owner cancels that one | [034d0c64](https://stellar.expert/explorer/testnet/tx/034d0c646e7804b96963495a55e62dfda13583149be125815e5395fc595ba303) |
| After the wait, Ada counts | [8234d06b](https://stellar.expert/explorer/testnet/tx/8234d06b77a85eb7cb260ef2f539e1e99ab1c04f1f6930fb50011cc13454f0d0) |
| The owner pays Ada | [86b1d658](https://stellar.expert/explorer/testnet/tx/86b1d658b78be894fc1ff27886f753c3edd399aab4422dc771b6241b8b4cb11d) |
| The recovery person asks for a new key | [f7c23d32](https://stellar.expert/explorer/testnet/tx/f7c23d32baad316623806e53813df8bc330d5b8a223d18910238fed9cc0e53ff) |
| The old phone stops it | [94f472bc](https://stellar.expert/explorer/testnet/tx/94f472bc56003c8756a3cba0d698dcaa408e130f9762fb3e2300b027ca9e63e7) |
| The recovery person asks again | [4b57d7a8](https://stellar.expert/explorer/testnet/tx/4b57d7a82e2ce57256870c05fa2c52d8a6bb716670e4a6eaa8027bca8cd82b26) |
| Finishing without waiting | refused in the dry run, error 717, nothing sent |
| After the wait, the new key takes over | [d377fddd](https://stellar.expert/explorer/testnet/tx/d377fdddbec26368aa66347648b45b3de2941591b72fb51b0604e0a6d2542777) |
| The old phone tries to pay | refused in the dry run, nothing sent |
| The new phone pays | [766c20de](https://stellar.expert/explorer/testnet/tx/766c20de99376a6a90ed57ae025814f8048884caa6233faff4ca0e0cf5965c18) |

**A wallet with two owners** (`npm run team`), on a wallet that waits 20 seconds instead of days. The passkeys and the recovery person are SIMULATED.

| Step | Record |
|---|---|
| Both owners approve: pay 10 | paid [1865734f](https://stellar.expert/explorer/testnet/tx/1865734f949eacd6a41b43dbbb7323db0ae46cfa416a6cfe83fdb87f098ed3b3) |
| Only the first owner approves | refused with 722 "need both", money unchanged [4d75d865](https://stellar.expert/explorer/testnet/tx/4d75d865ad6386fa8282c949f10b470f7ee0596647ed51f048723ac0ed0dbdd9) |
| Only the second owner approves | refused with 722 "need both", money unchanged [ddf47016](https://stellar.expert/explorer/testnet/tx/ddf47016691c7688efed4d12713b63865001f82ffa468fd0212e2e8a194ad860) |
| Both propose the name Ada | [32b9a75c](https://stellar.expert/explorer/testnet/tx/32b9a75c513c91b1c894efb424483d006b4d067c924dfff8068c6666cb8afe7e) |
| The second owner alone cancels it | [d7dc2f55](https://stellar.expert/explorer/testnet/tx/d7dc2f551c8feab754dfc0e8f9952dd1650c0c71bdccb42ea617cf635e638bf0) |
| The recovery person asks for a new key for the second owner | [488979b4](https://stellar.expert/explorer/testnet/tx/488979b438fc4dcbca4c7280c3ea4cba496e6989bf2d779200d943ff8a36b61b) |
| The first owner alone stops it | [12ae8175](https://stellar.expert/explorer/testnet/tx/12ae8175158cb8fff7e98ba5ab4dad27fa67387f512e312dec5978986a0c52ac) |
| The recovery person asks again | [5b3505c9](https://stellar.expert/explorer/testnet/tx/5b3505c94b45f4144dc998edbd2f478141ff9e5a6d0c87e7ed394bf840a7cfcd) |
| After the wait, only the second owner's key is replaced | [19b7f5d3](https://stellar.expert/explorer/testnet/tx/19b7f5d3d55ed5bbde530d47e1e75c4ba9de10395572c1e1ea8b355b7b163a52) |
| The first owner and the new phone approve: pay 10 | paid [520c4e80](https://stellar.expert/explorer/testnet/tx/520c4e80ab60056e4105d2f89cd4ddeeb57a0e997e9902121ef33244cebb55cd) |

| Contract | Testnet address |
|---|---|
| wallet | `CBIJWAG2KSLYXNKDDVA6DZ22ONULV6V7LEKU63HFHLO7KE76FTFAXJMQ` |
| coin | `CDB2VHONKTORCHKKHWD7LUQUJ7Y2VE6WHIT5LUHFFYPHYSCBEDYFVENL` |
| demo_savings | `CD6I7V4IYRQQJCREHKD36FHAZHN2LJUJII6Y75Z7QWMMBYCKPA3Y5QD4` |
| honest_shop | `CCCJGVBDU55K3DJ7ECEDRYS6APHQOXUQJB3OZEM247SROATKCB6H3JUO` |
| scam_shop | `CDSQ7FM47HM33JUNHA5Z3AGOZZJWEZ2PE2BLCM742LTYLELZA2GK7LQY` |
| switcher | `CDMC6SWM3U2RWPNNUFTH57IXYMK37UAGMXNREV6N7BMYJ42BDE64GEQW` |
| switch_shop | `CCJH5VDSFJS6C6GOVER7GO5UDKO6SDFDEC6BVY26A2EWNCSQUVR7OPQM` |
| fake_coin | `CAWN3DBID2WDLFU7225BYTDAK6VGV3F5UBYFLH5S5LKJ6FOKMD33B3SO` |
| wallet that saves in Blend | `CAUO4OASXB7QNITJXEIIDNYJVGKQY73FXCOQJP4MIFKEQZLUZ4IU5GYW` |
| wallet with two owners | `CBBRXXVUVETH2XOTCVR4L5HUXKHQLNDGFDILFT7W7WV4NH5QK2YX4UVW` |
| blend_reader | `CBZRGCMSYSHGNHMP3M2CWOFNGCO6NNSYUTAPLLXTI3MJG4DPYLW5FAMF` |
| wallet with short waits | `CAXSZYBNX3REHODAC37XLRKM3XSSIXICV4U35CUAQJYFRFGCWT3IEQHM` |

The price check (`npm run fair`), the recovery by two of three helpers (`npm run family`) and their addresses are in [PROOF.md](PROOF.md).

## Holes found while building, and what checks them now

| Hole | Test |
|---|---|
| A coin added as "not a coin" would go unwatched | `changes::dangerous_apps_are_refused_at_the_door` |
| The page could say "Nothing was paid" while a payment was under way | browser: `while waiting, and when an answer is lost` |
| After a lost answer and a second tap, the page could say "Your money is safe" although it had paid | same test |
| Two customers at once shared one fee account, and Stellar dropped one payment | browser run failed; now `eight fee accounts, and one that still waits for Stellar is never used a second time` |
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
| A demo wallet signed 32 bytes that our server did not understand. A visitor with a changed page could have used it for something off the list | unit: `payer.test.ts`, the tests of `listed()` |
| Two servers that shared fee accounts made Stellar accept a transaction and then drop it, and the page said "Not known yet" | a fee account is now held until its transaction is in, and a lost one is sent again. unit: `payer.test.ts` |
| Attack review, 28 December, tried on testnet: with a changed page, our demo wallet approved a price check about other numbers than its swap, and [paid 50 dollars for a tenth of their worth](https://stellar.expert/explorer/testnet/tx/a5c502220ddb0b95ec6cc27abdc29ec7d247a4eaa545ccd519cc4dff9ade2a63). A real wallet's page works the check out from the ending itself | unit: `the simulated finger signs only the steps on our list, with an honest ending`. The same attack again on testnet: our server answers "Not a payment from our list" and signs nothing |
| Attack review: two attacks at once on one demo wallet made "Be the thief" say "Your attack worked", although Stellar had undone it | unit: `be the thief: the verdict comes from the money, and a broken ending is never hidden`. The page also no longer starts a second attack on a wallet with a payment on its way. Again on testnet, with two attacks at once: one [paid honestly](https://stellar.expert/explorer/testnet/tx/4e0315d8d6620564b13b5b0318140cef0e342a13f835d73c4bbd3b3ac1c6947c), the other was [refused, 704](https://stellar.expert/explorer/testnet/tx/65b1dcc4639b0f77482113952b00e76d8fac193e776563370fa940d2d12cc799), and the page says "No clear result" |
| Attack review: IPv6 addresses written short counted as many visitors | unit: `one block of IPv6 addresses is one visitor, however it is written` |
| Attack review: a stranger could send a demo wallet a cent, and the pair came back broken again and again | unit: `a demo wallet that somebody sent money to is not given out again`. Again on testnet: the touched pair stayed away, the untouched one came back |
| `npm run demo` stopped when the test dollar's random address came after the address of lumens, about one time in six. Found in a clean folder | the scripts now sort the coins, as the page always did. Run again in that same folder |
| `npm run demo` stopped at one lost connection | the scripts now ask again |
| A swap at a terrible price in "Same scam. Two wallets." failed before the price check could refuse it, because the shop's balance was marked "only read" | browser: `a swap at a terrible price robs the ordinary wallet, and the price check stops it in VOW` |
| Several people behind one internet address locked each other out of "Rob them both" and "Be the thief": our server counted 10 requests a minute together. Found because our own tests did it to each other | the limits are higher now, for the requests that cost us little. The full browser run has a test that sends 8 at once beside the others |
| While somebody waited for demo wallets, one lost answer ended the waiting | browser: `Stellar does not answer: it says so, and shows no result` |
| The first owner of a shared wallet would have received the recovery link for both keys. Noticed while designing it | unit: `a partner's ticket only works with the secret that never left their phone` |
| Second attack review, 28 December, on the receipt and the loan page. No attack broke an approved ending. A dishonest app could write events with the names of Stellar's own notes ("fn_call", "fn_return"), and the receipt believed them: "Got 1 dollars" for a payment of 50. Shown with made-up records, before it was online | the receipt now counts only what Stellar itself marks as its own. unit: `an app cannot write its own receipt with events that look like Stellar's` |
| Second review: an app that failed with the number 704 looked like a refusal by the wallet. The other way round, "Another app failed" was said when [the approval was used a second time](https://stellar.expert/explorer/testnet/tx/67841d1c2900a2b1b63f87221720a91494777945cab8544b9e88508073f61bc8) or came from the wrong key | unit: `an app's own error is not the wallet's rule, even with the same number`, `refused before the first step: no app is blamed` |
| Second review: the simulated finger of the loan page signed 12 times at once instead of twice, and a wallet could go back into the line while somebody still used it. "Be the thief" had the same gap | unit: `a demo wallet approves no more than it may, also when many ask at once or it goes back into the line meanwhile`. A loan wallet is also looked at again before anybody gets it |
| Second review: "Got -.5 dollars" if somebody ended with less than before | unit: `somebody who ends with less than before: the number is readable` |

**Tests that were wrong, and what we changed.** The contrast check in `helpers.ts` looked at a list of steps while its second line was still fading in, which takes a third of a second. It now waits until every line is there, and then checks the same things. The test of "Read my day" expected 7 days at every hour, and now expects 6 in the last hour before midnight. In "Read my day" the test rounded the lumens to the nearest hundredth, while the page always cuts, so that it never says more than there is (181.64566 is "181.64"). The test now cuts too, and still compares every digit that the page shows. In "Be the thief" a unit test called a payment that Stellar had undone "Your attack worked". Stellar undoes every step of a failed payment, so the test now expects "No clear result".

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
| Blend request types: 2 supply collateral, 3 withdraw collateral, 4 borrow, 5 repay | blend-contracts-v2 `pool/src/pool/actions.rs` |
| Paying Blend more than the debt: the whole amount goes in, the rest comes back, and a debt at zero is removed from the position | blend-contracts-v2 `pool/src/pool/actions.rs` and `user.rs`, and transaction `3c9115b3…`, where 0.01 lumens went in and 0.0096516 came back |
| Blend writes down `borrow` and `repay` as events of the pool, with the coin, the borrower and the amount | blend-contracts-v2 `pool/src/events.rs`, and the events of the borrowing `ce815812…` and the closing `7d7fb5a9…` |
| A loan of 100 lumens in this test pool grew by about 0.0004 lumens a minute | measured on 28 December |
| Agent Card: a daily cap and a most per payment, enforced on Stellar testnet | its README, https://github.com/402md/agentcard, read on 28 December 2026 |
| Stacks post-conditions, Lighthouse, Truepane, Leash, Previa | the pages linked in the README, read on 27 December 2026 |
| Drift, 1 April 2026: about $285 million, and signers approved requests that "appeared routine but carried hidden authorizations" | the TRM Labs page linked in the README, read on 28 December 2026 |
| Previa: a daily limit kept by the contract | its README, https://github.com/Expat-Q/Previa, read on 28 December 2026 |
| Vanguard and TechCabal, as linked in the README | both sites answer 403 to programs. A person should open them before the submission |
| Package versions in BUILD_PROMPT section 6 are the latest | npm registry and crates.io index |
| The times on our screens and in the README | measured on 28 December on our own computer, 0.28 seconds away from Stellar's test server: "Rob them both" with prepared wallets 23 to 27 seconds (5 runs), a new wallet 13 and 14 seconds, "Be the thief" 15 and 25 seconds, `npm run demo` 513 seconds. Right after the server starts, "Rob them both" took 59 to 75 seconds (3 runs), because it had to make the wallets first. The loan page took 39 and 40 seconds |
| Hackathon rules page | UNKNOWN. The site refuses automated reading (HTTP 405) |
| `npm audit` reports `axios`, used by the Stellar SDK, as high severity | Our script imports the SDK's standard build, not its separate axios build. Check again before release |
| Cloudflare free plan: 10 ms of CPU for each request, 1 second to start, 50 outside calls | https://developers.cloudflare.com/workers/platform/limits/ |
| Our fee payer needs about 60 to 90 ms of CPU to make a wallet once warm, on this PC with recorded answers. Whether Cloudflare's free plan allows it: UNKNOWN until tried | measured here |
| `ExecutableRefs::set`, `ContractExecutable::ExternalRef`, `deploy_contract` | installed source of `soroban-sdk` 30.1.0: `executable_refs.rs`, `deploy.rs` |
| Stellar's server can answer PENDING to two different transactions with the same account and number, and then drop one | tried on 28 December on testnet: 4 of 6 times |
| The free server keeps events for about 7 days (120,960 ledgers) | https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/getEvents and `getHealth` of the server |
| `getEvents` looks through about 10,000 ledgers for one question, even if asked for more | measured on testnet, 28 December: the place in its answer. Not found in the documentation |
| Reflector: `lastprice`, and its testnet address for prices from exchanges | https://developers.stellar.org/docs/data/oracles/oracle-providers and calls to the contract on testnet. Reflector's own documentation page gave no text to a program |
| Chainlink on Stellar testnet: the XLM feed, its data id, and that it writes when the price moves by half a percent or else about once a day (86,355 seconds) | https://docs.chain.link/data-feeds/stellar, https://docs.chain.link/files/json/feeds-stellar-testnet.json and calls to the contract on testnet |
| `get_delegated_signers`, `delegate_auth` | installed source of `soroban-sdk` 30.1.0: `custom_account.rs` |
| `buildWithDelegatesEntry`, `authorizeEntry` with `forAddress` | installed types of `@stellar/stellar-sdk` 17.5.0: `lib/esm/base/auth.d.ts` |
| `npm audit`, 28 December: 2 high, both `axios` through the Stellar SDK | our built files contain no `axios`. More in [SECURITY.md](../SECURITY.md) |
