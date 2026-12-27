# Status, 27 December 2026

**Gates 0, 1, 2 and 3 are passed.** Next is Gate 4, a real passkey in a real browser.

| Part | Status |
|---|---|
| Wallet contract | WORKS ON TESTNET, with a SIMULATED passkey |
| Demo savings, honest shop, scam shop | WORKS ON TESTNET |
| Deploy script (`npm run testnet`, after `stellar contract build`) | WORKS ON TESTNET |
| Blend reader | TESTED LOCALLY with a pretend pool |
| Talking page, shop pages, fee payer | PLANNED |
| Real passkey, real device, real Blend | PLANNED |

**Needed from the owner**
- The final web address. The testnet wallet made today belongs to `localhost` and is only a proof
- Free disk space: under 1 GB is left, and browser tests need more
- The hackathon rules page, pasted

**Notes**
- The attacker's job was done by the lead, not by a separate helper.
- Whoever holds the old phone and can unlock it can stop recovery again and again. That follows from the rule that the old key can stop it.
- An app without a reader is only as safe as its allowed buttons. The wallet says so when it is added.
- Testnet proves the ending check stops these three tricks. The other named attacks are local tests only.

**Next step:** create a wallet and approve a payment with a real browser passkey.
