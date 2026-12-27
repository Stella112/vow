# Status, 27 December 2026

**Gates 0 to 3, 5 and 6 are passed. Gate 8 is built and works on testnet.** Gates 4 and 7 need the owner's own phone, and so an online address. Nothing is online or published.

| Part | Status |
|---|---|
| Wallet contract, final version | WORKS ON TESTNET, with a SIMULATED passkey |
| Demo savings, honest shop, scam shop, shared-code shop | WORKS ON TESTNET |
| Real Blend: save, take back, theft refused, loan refused | WORKS ON TESTNET, from a script. The page can add Blend to a wallet but has no Blend savings screen |
| Talking page: Welcome, Home, Request, Result | WORKS ON TESTNET in Chrome on this PC, with a SIMULATED passkey |
| People and apps, Lost phone | WORKS ON TESTNET in Chrome on this PC. The passkey and the recovery person are SIMULATED |
| Shop pages and fee payer | WORKS ON TESTNET, running on this PC |
| README, submission text, video script | WRITTEN |
| Clean folder, following only the README | WORKS ON TESTNET, with a SIMULATED passkey, in 4 minutes |
| Online address, real passkey, real device, real screen reader, video | PLANNED |

**Needed from the owner**
- A yes to putting the wallet and shops online, and a free Cloudflare account
- Tests on the iPad and phone, with eyes closed and VoiceOver on
- A yes before the code is published. Git commits carry the owner's git name and email address
- The hackathon rules page, pasted
- More free disk space. Less than 1 GB is free

**Known risks**
- Cloudflare's free plan allows 10 ms of CPU for each request. Making a wallet needs more than that on this PC. It may be refused there: UNKNOWN until tried.
- Three secrets would have to be stored at Cloudflare: DEPLOYER, ISSUER and RECOVERY. All are throwaway testnet keys.
- Whoever holds the old phone and can unlock it can stop recovery again and again. That follows from the rule that the old key can stop it.
- Whoever has the recovery link can ask for a new key again and again. The owner's phone can stop each one within 3 days.
- An app without a reader is only as safe as its allowed buttons. The wallet says so when it is added.
- The fee payer's limits are counted for each running copy, so they are weaker online.
- The page asks one Stellar server. A dishonest server could mislead the page, but not the contract.
