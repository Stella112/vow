# Status, 27 December 2026

**Gates 0 to 3, 5 and 6 are passed. Gate 8 is built and works on testnet.** Gates 4 and 7 need the owner's own phone. VOW is online at https://vow-wallet.duckdns.org. The code is not published.

| Part | Status |
|---|---|
| Wallet contract, final version | WORKS ON TESTNET, with a SIMULATED passkey |
| Demo savings, honest shop, scam shop, shared-code shop | WORKS ON TESTNET |
| Real Blend: save, take back, theft refused, loan refused | WORKS ON TESTNET, from a script. The page can add Blend to a wallet but has no Blend savings screen |
| Talking page: Welcome, Home, Request, Result | WORKS ON TESTNET in Chrome on this PC, with a SIMULATED passkey |
| People and apps, Lost phone | WORKS ON TESTNET in Chrome on this PC. The passkey and the recovery person are SIMULATED |
| Shop pages and fee payer | WORKS ON TESTNET, online and on this PC |
| README, submission text, video script | WRITTEN |
| Clean folder, following only the README | WORKS ON TESTNET, with a SIMULATED passkey, in 4 minutes |
| Online address | WORKS ON TESTNET, with a SIMULATED passkey. On the owner's shared server, limited to 250 MB of memory |
| Real passkey, real device, real screen reader, video | PLANNED |

**Needed from the owner**
- Tests on the iPad and phone, with eyes closed and VoiceOver on
- A yes before the code is published. Git commits carry the owner's git name and email address
- The hackathon rules page, pasted
- More free disk space. Less than 1 GB is free

**Known risks**
- The addresses are free DuckDNS names. If the owner loses that account, the link and every wallet made there stop working.
- Three throwaway testnet keys are stored on the server, readable only by its administrator.
- Whoever holds the old phone and can unlock it can stop recovery again and again. That follows from the rule that the old key can stop it.
- Whoever has the recovery link can ask for a new key again and again. The owner's phone can stop each one within 3 days.
- An app without a reader is only as safe as its allowed buttons. The wallet says so when it is added.
- The fee payer's limits are kept in memory, so a restart resets them.
- The page asks one Stellar server. A dishonest server could mislead the page, but not the contract.
