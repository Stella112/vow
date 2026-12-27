# Status, 27 December 2026

**Gates 0 to 3 are passed again under the second version of the plan.** Next is Gate 4, a real passkey on a real phone. It waits for the owner's yes to going online.

| Part | Status |
|---|---|
| Wallet contract with double limits, payment number and rules number | WORKS ON TESTNET, with a SIMULATED passkey |
| Demo savings, honest shop, scam shop, shared-code shop | WORKS ON TESTNET |
| Talking page: Welcome, Home, Request, Result | WORKS ON TESTNET in Chrome on this PC, with a SIMULATED passkey |
| Shop pages and fee payer | WORKS ON TESTNET, running on this PC |
| Blend reader | TESTED LOCALLY with a pretend pool |
| People and apps screen, Lost phone screen | PLANNED (Gate 8). The contract side is TESTED LOCALLY |
| Online address, real passkey, real device, real Blend | PLANNED |

**Needed from the owner**
- Yes to putting the wallet and shops online, and a free Cloudflare account
- More free disk space. About 1 GB is free, so build files must be thrown away and rebuilt
- The hackathon rules page, pasted

**Known risks**
- Cloudflare's free plan allows 10 ms of CPU for each request. Making a wallet needs more than that on this PC. It may be refused there: UNKNOWN until tried.
- Whoever holds the old phone and can unlock it can stop recovery again and again. That follows from the rule that the old key can stop it.
- An app without a reader is only as safe as its allowed buttons. The wallet says so when it is added.
- The fee payer's limits are counted for each running copy, so they are weaker online.
