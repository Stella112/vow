# Status, 28 December 2026

**Online** at [vow-wallet.duckdns.org](https://vow-wallet.duckdns.org), code at [github.com/Stella112/vow](https://github.com/Stella112/vow). Everything marked "not online yet" is finished on the branch `polish` and waits for the owner's yes.

| Part | Status |
|---|---|
| Wallet contract. Not changed since 28 December, SHA-256 `a9b4f7c2…` | WORKS ON TESTNET, with a SIMULATED passkey |
| Demo savings, honest shop, scam shop with eight tricks, shared-code shop | WORKS ON TESTNET |
| Real Blend: save, take back, theft refused, loan refused | WORKS ON TESTNET, from a script. Saving and taking out also in the page |
| Real Blend: borrow, pay back some, close the loan at exactly 0 | WORKS ON TESTNET, from a script and in Chrome on this PC, with a SIMULATED passkey. Not online yet |
| Home with four choices: Pay, Read my day, Savings and loans, People and apps | WORKS ON TESTNET in Chrome on this PC. Not online yet |
| Receipt under every payment | WORKS ON TESTNET in Chrome on this PC. Not online yet |
| "The payment worked. The loan is still there." | WORKS ON TESTNET in Chrome on this PC, with SIMULATED approvals. Not online yet |
| `web/kit/ending.ts` for other developers | TESTED LOCALLY: the same bytes as four payments that are on Stellar. Our page uses it. Not online yet |
| Request, Result, names, lost phone, earphones choice, similar-name warning, "read everything to me", a trusted helper | WORKS ON TESTNET in Chrome on this PC, with a SIMULATED passkey |
| Two people share one wallet | WORKS ON TESTNET, from a script and in Chrome on this PC, with two SIMULATED phones |
| "Same scam. Two wallets.", "See how it was stopped", "Be the thief" | WORKS ON TESTNET, with SIMULATED approvals |
| "Read my day" | WORKS ON TESTNET in Chrome on this PC |
| Fair price: a swap is compared with Reflector and Chainlink | WORKS ON TESTNET, from a script and in the page. Old and disagreeing feeds are SIMULATED |
| Skill file for AI assistants, and a scripted assistant | WORKS ON TESTNET in Chrome on this PC. The assistant is SIMULATED |
| Recovery by two of three helpers | WORKS ON TESTNET, from a script, with SIMULATED phones. **No pages** |
| Checks on GitHub for every push | They ran and passed on 28 December: [run 52379507058](https://github.com/Stella112/vow/actions/runs/52379507058). The wallet file built there is not the deployed one (`cbcb978e…` and not `a9b4f7c2…`). Why: UNKNOWN. So there is no "built from this code" badge |
| README, submission text, video script, phone checklist, security notes, developer guide | WRITTEN |
| Real passkey, real device, real screen reader, video | PLANNED |

**Needed from the owner**
- A yes before the new parts go online and into the public code
- The test on a phone and an iPad: [DEVICE_TEST.md](DEVICE_TEST.md)
- The video: [VIDEO.md](VIDEO.md), and sending in the submission: [SUBMISSION.md](SUBMISSION.md)

**Known risks**
- Test wallets made before two owners were added cannot be used any more. The page says so and offers a new one.
- Wallets made on the live site before the version `835f84f` keep working, but show no swap button: they do not know the new swap and its price check. A new wallet does.
- A loan in Blend grows every moment. If it gets too big for the savings behind it, Blend can sell those savings. The page lets you borrow at most half of what they are worth.
- In a shared wallet, the recovery person could replace both keys, one after the other, if both owners ignore the warnings for 3 days each.
- The half-approved request waits on our server for five minutes. The server can lose it, but cannot change it unnoticed: the second phone and the contract check it again.
- A helper's key is kept in the helper's browser. Whoever can read that browser can ask for a new key, which the owner's phone can stop within 3 days.
- The demo swap has a limited amount of test lumens. When they run out, the page says how many are left, and nothing is taken.
- If Reflector or Chainlink stop writing prices on the test network, or disagree by more than 2 percent, every swap is refused until they are back. The page says why.
- "Read my day" depends on Stellar's free public server, which answers slowly when many people ask. A day can take 20 seconds or more.
- The addresses are free DuckDNS names. If the owner loses that account, the link and every wallet made there stop working.
- Three throwaway testnet keys are stored on the server, readable only by its administrator.
- Whoever holds the old phone and can unlock it can stop recovery again and again. That follows from the rule that the old key can stop it.
- Whoever has the recovery link can ask for a new key again and again. The owner's phone can stop each one within 3 days.
- An app without a reader is only as safe as its allowed buttons. The wallet says so when it is added.
- The fee payer's limits are kept in memory, so a restart resets them.
- The page asks one Stellar server. A dishonest server could mislead the page, but not the contract.
